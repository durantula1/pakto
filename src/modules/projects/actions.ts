"use server";

import {
  caseKindValues,
  customKindField,
  resolveCaseKind,
} from "@/modules/cases/custom-kinds";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { captureCompanyEvent } from "@/lib/analytics/posthog-server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  caseDetails,
  caseProceedings,
  projectContacts,
  projectMembers,
  projects,
  timelineEvents,
  type ProceedingInstance,
} from "@/db/schema";
import type { CaseKind } from "@/db/schema";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  requireOwner,
  requirePermission,
  requireProjectCapability,
} from "@/lib/authz/project-access";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireActiveProject } from "@/modules/projects/lifecycle";
import { createClient } from "@/modules/clients/operations";
import { epepCaseKinds, epepCourts } from "@/db/schema";
import { caseKindFor, instanceFor } from "@/modules/epep/kinds";
import { syncProceeding } from "@/modules/epep/sync";
import { insertCaseLink } from "@/modules/cases/links";
import { isValidEik, normalizeEik } from "@/lib/eik";
import { watchCompany } from "@/modules/registry/watch";
import {
  clientConfirmedEmail,
  findClientDuplicate,
  findUsableClient,
} from "@/modules/clients/queries";

const projectSchema = z.object({
  name: z.string().trim().min(2, "Въведи име на проекта.").max(160),
  siteAddress: z.string().trim().max(300).optional(),
  reference: z.string().trim().max(80).optional(),
  // A law firm's case: court and number of the first proceeding, and the kind of case.
  court: z.string().trim().max(120).optional(),
  caseNumber: z.string().trim().max(60).optional(),
  caseKind: z.enum(caseKindValues).optional(),
  customKind: customKindField,
  // "Извън съда": an institution, a notary, negotiations. No court instance is made for it.
  setting: z.enum(["court", "outside"]).optional(),
  contactName: z.string().trim().max(160).optional(),
  contactEmail: z
    .union([z.literal(""), z.email("Провери имейла, нещо в него не е наред.")])
    .optional(),
  contactPhone: z.string().trim().max(40).optional(),
  // A law firm's new company client: its ЕИК, then watched in the Commercial Register.
  contactEik: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? normalizeEik(value) : null))
    .refine(
      (value) => value === null || isValidEik(value),
      "Този ЕИК не е валиден. Провери цифрите.",
    ),
  clientId: z.union([z.literal(""), z.uuid()]).optional(),
  // A case found in ЕПЕП on the new-case form: the first proceeding is linked to it.
  epepCourtId: z.coerce.number().int().positive().optional(),
  epepCaseKindId: z.coerce.number().int().positive().optional(),
  epepRegNumber: z.coerce.number().int().positive().max(9_999_999).optional(),
  epepRegYear: z.coerce.number().int().min(2000).max(2100).optional(),
  // A law firm's new case linked to one it already has (the appeal of it, or its private appeal).
  linkProjectId: z.union([z.literal(""), z.uuid()]).optional(),
  linkRole: z
    .enum(["lower", "higher", "main", "private_appeal", "other"])
    .optional(),
  linkAct: z.string().trim().max(200).optional(),
});

export async function createProjectAction(
  formData: FormData,
): Promise<ActionResult | void> {
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Провери полетата." };
  const data = parsed.data;
  const context = await requireTenantContext();
  await requirePermission(context, "projects.create");
  const legal = context.features.vertical === "legal";
  const outside = legal && data.setting === "outside";
  // A case has no site address; the court stands in its place wherever the address is shown.
  const siteAddress = legal ? (data.court ?? "") : (data.siteAddress ?? "");
  if (!legal && siteAddress.length < 3) return { error: "Въведи адрес." };
  const database = getDatabase();

  // Found in ЕПЕП: court, number and kind come from its own lists, not from what the browser sent.
  let epep: {
    courtId: number;
    caseKindId: number;
    regNumber: number;
    regYear: number;
    court: string;
    caseNumber: string;
    caseKind: CaseKind;
    instance: ProceedingInstance;
  } | null = null;
  if (
    legal &&
    !outside &&
    data.epepCourtId &&
    data.epepCaseKindId &&
    data.epepRegNumber &&
    data.epepRegYear
  ) {
    const [[court], [kind]] = await Promise.all([
      database
        .select()
        .from(epepCourts)
        .where(eq(epepCourts.id, data.epepCourtId))
        .limit(1),
      database
        .select()
        .from(epepCaseKinds)
        .where(eq(epepCaseKinds.id, data.epepCaseKindId))
        .limit(1),
    ]);
    if (!court || !kind)
      return { error: "Избери съд и вид дело от списъка на ЕПЕП." };
    epep = {
      courtId: court.id,
      caseKindId: kind.id,
      regNumber: data.epepRegNumber,
      regYear: data.epepRegYear,
      court: court.name.slice(0, 120),
      caseNumber:
        `${kind.name} № ${data.epepRegNumber}/${data.epepRegYear}`.slice(0, 60),
      caseKind: caseKindFor(kind.name),
      instance: instanceFor(kind.name, court.name),
    };
  }

  const link =
    legal && data.linkProjectId
      ? {
          otherProjectId: data.linkProjectId,
          role: data.linkRole ?? "lower",
          appealedAct: data.linkAct || null,
        }
      : null;
  if (link) {
    try {
      await requireProjectCapability(context, link.otherProjectId, "view");
    } catch {
      return { error: "Делото за свързване не е намерено. Избери го отново." };
    }
  }

  // An existing client brings their details; a new one must not repeat someone already on file.
  const existing = data.clientId
    ? await findUsableClient(context, data.clientId)
    : null;
  if (data.clientId && !existing)
    return { error: "Клиентът не е намерен. Избери го отново." };
  const contact = existing
    ? { name: existing.name, email: existing.email, phone: existing.phone }
    : {
        name: data.contactName ?? "",
        email: data.contactEmail || null,
        phone: data.contactPhone || null,
      };
  const newEik = !existing && legal ? data.contactEik : null;
  if (!existing) {
    if (contact.name.length < 2) return { error: "Въведи име на клиента." };
    const duplicate = await findClientDuplicate(context, contact);
    if (duplicate) {
      return {
        error: `Клиент с този имейл или телефон вече съществува: ${duplicate.name} (${duplicate.projects} ${duplicate.projects === 1 ? "проект" : "проекта"}). Избери го от „Съществуващ клиент“.`,
      };
    }
  }

  // A client who confirmed this email before does not confirm it again for a new project.
  const confirmed = existing ? await clientConfirmedEmail(existing.id) : null;
  const inherited =
    confirmed && contact.email?.trim().toLowerCase() === confirmed
      ? new Date()
      : null;

  const created = await database.transaction(async (transaction) => {
    const clientId =
      existing?.id ??
      (await createClient(transaction, {
        organizationId: context.organizationId,
        createdBy: context.userId,
        ...contact,
        eik: newEik,
      }));
    const [project] = await transaction
      .insert(projects)
      .values({
        organizationId: context.organizationId,
        clientId,
        name: data.name,
        siteAddress: epep?.court ?? siteAddress,
        reference: data.reference || null,
        createdBy: context.userId,
      })
      .returning({ id: projects.id });
    if (!project) throw new Error("Проектът не беше създаден.");

    let proceedingId: string | null = null;
    if (legal) {
      const kind = epep?.caseKind ?? data.caseKind ?? "civil";
      const resolved = await resolveCaseKind(
        transaction,
        context.organizationId,
        kind,
        data.customKind,
      );
      await transaction.insert(caseDetails).values({
        projectId: project.id,
        organizationId: context.organizationId,
        ...resolved,
      });
      // Outside court, and for a consultation, a row is kept only when there is an institution or a number.
      if ((kind !== "advice" && !outside) || data.court || data.caseNumber) {
        const [proceeding] = await transaction
          .insert(caseProceedings)
          .values({
            organizationId: context.organizationId,
            projectId: project.id,
            position: 1,
            instance: outside
              ? "other"
              : kind === "enforcement"
                ? "enforcement"
                : epep
                  ? epep.instance
                  : "first",
            court: epep?.court ?? (data.court || null),
            caseNumber: epep?.caseNumber ?? (data.caseNumber || null),
            ...(epep
              ? {
                  epepCourtId: epep.courtId,
                  epepCaseKindId: epep.caseKindId,
                  epepRegNumber: epep.regNumber,
                  epepRegYear: epep.regYear,
                  epepLinkedBy: context.userId,
                }
              : {}),
          })
          .returning({ id: caseProceedings.id });
        proceedingId = proceeding?.id ?? null;
      }
    }

    await transaction.insert(projectMembers).values({
      projectId: project.id,
      userId: context.userId,
      permission: "view",
    });
    await transaction.insert(projectContacts).values({
      projectId: project.id,
      organizationId: context.organizationId,
      clientId,
      ...contact,
      ...(inherited ? { emailVerifiedAt: inherited, lockedAt: inherited } : {}),
      portalRole: "approver",
      isPrimary: true,
    });
    await transaction.insert(timelineEvents).values({
      organizationId: context.organizationId,
      projectId: project.id,
      actorType: "staff",
      actorId: context.userId,
      eventType: "project_created",
      visibility: "internal",
      metadata: { projectName: data.name },
    });
    return { id: project.id, proceedingId };
  });

  if (link)
    await insertCaseLink({
      organizationId: context.organizationId,
      userId: context.userId,
      projectId: created.id,
      ...link,
    })
      .then(() => revalidatePath(`/app/projects/${link.otherProjectId}`))
      .catch((cause) => console.error("[case-link] on create", cause));

  // Found in ЕПЕП: read its hearings and acts now. A failure only shows on the case ("Обнови"), the case exists.
  if (epep && created.proceedingId)
    await syncProceeding(created.proceedingId).catch((cause) =>
      console.error("[epep] first sync", cause),
    );

  if (newEik) await watchCompany(newEik);

  captureCompanyEvent("project_created", context.organizationId, {
    vertical: legal ? "legal" : "default",
  });
  revalidatePath("/app/projects");
  revalidatePath("/app/clients");
  redirect(`/app/projects/${created.id}?notice=project-created`);
}

const detailsSchema = z.object({
  projectId: z.uuid(),
  name: z.string().trim().min(2, "Въведи име на проекта.").max(160),
  siteAddress: z.string().trim().max(300).default(""),
  reference: z.string().trim().max(80).optional(),
});

function refreshProject(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app/projects");
  revalidatePath("/app");
}

/** Name, address and the company's own reference. The client sees name and address in the portal. */
export async function updateProjectDetailsAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = detailsSchema.parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    // A case's "address" is its court and may be empty; a project needs a real address.
    if (context.features.vertical !== "legal" && data.siteAddress.length < 3)
      throw new Error("Въведи адрес.");
    await requireProjectCapability(context, data.projectId, "manage");
    await requireActiveProject(context.organizationId, data.projectId, {
      allowCompleted: true,
    });
    await getDatabase().transaction(async (tx) => {
      const [before] = await tx
        .select({ name: projects.name, siteAddress: projects.siteAddress })
        .from(projects)
        .where(
          and(
            eq(projects.id, data.projectId),
            eq(projects.organizationId, context.organizationId),
          ),
        )
        .for("update")
        .limit(1);
      if (!before) throw new Error("Проектът не е намерен.");
      await tx
        .update(projects)
        .set({
          name: data.name,
          siteAddress: data.siteAddress,
          reference: data.reference || null,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, data.projectId));
      await tx.insert(timelineEvents).values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        actorType: "staff",
        actorId: context.userId,
        eventType: "project_updated",
        visibility: "internal",
        metadata: { before, name: data.name, siteAddress: data.siteAddress },
      });
    });
    refreshProject(data.projectId);
  }, "Проектът не беше записан.");
}

type LifecycleMove = {
  from: ("active" | "completed" | "archived")[];
  to: "active" | "completed" | "archived";
  event: string;
  ownerOnly?: boolean;
  visibility: "client" | "internal";
};

const lifecycleMoves = {
  complete: {
    from: ["active"],
    to: "completed",
    event: "project_completed",
    visibility: "client",
  },
  reopen: {
    from: ["completed"],
    to: "active",
    event: "project_reopened",
    visibility: "client",
  },
  archive: {
    from: ["completed"],
    to: "archived",
    event: "project_archived",
    ownerOnly: true,
    visibility: "internal",
  },
  restore: {
    from: ["archived"],
    to: "completed",
    event: "project_restored",
    ownerOnly: true,
    visibility: "internal",
  },
} satisfies Record<string, LifecycleMove>;

/**
 * Project lifecycle: active → completed → archived. Completing ends the work (the portal turns
 * read-only for decisions, reminders stop); reopening brings it back. Only a completed project is archived.
 */
export async function moveProjectAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { projectId, move } = z
      .object({
        projectId: z.uuid(),
        move: z.enum(["complete", "reopen", "archive", "restore"]),
      })
      .parse(Object.fromEntries(formData));
    const step: LifecycleMove = lifecycleMoves[move];
    const context = await requireTenantContext();
    await requireProjectCapability(context, projectId, "manage");
    if (step.ownerOnly) await requireOwner(context);
    await getDatabase().transaction(async (tx) => {
      const [project] = await tx
        .select({ status: projects.status })
        .from(projects)
        .where(
          and(
            eq(projects.id, projectId),
            eq(projects.organizationId, context.organizationId),
          ),
        )
        .for("update")
        .limit(1);
      if (!project) throw new Error("Проектът не е намерен.");
      if (!step.from.includes(project.status))
        throw new Error(
          "Проектът вече е в друго състояние. Презареди страницата.",
        );
      const now = new Date();
      await tx
        .update(projects)
        .set({
          status: step.to,
          completedAt:
            step.to === "active"
              ? null
              : step.to === "completed" && move === "complete"
                ? now
                : undefined,
          archivedAt: step.to === "archived" ? now : null,
          updatedAt: now,
        })
        .where(eq(projects.id, projectId));
      await tx.insert(timelineEvents).values({
        organizationId: context.organizationId,
        projectId,
        actorType: "staff",
        actorId: context.userId,
        eventType: step.event,
        visibility: step.visibility,
        metadata: {},
      });
    });
    refreshProject(projectId);
  }, "Състоянието на проекта не беше сменено.");
}
