"use server";

import {
  caseKindValues,
  customKindField,
  listCustomKinds,
  resolveCaseKind,
} from "@/modules/cases/custom-kinds";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  caseDetails,
  caseProceedings,
  projects,
  timelineEvents,
} from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { instanceLabels } from "@/modules/cases/labels";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || null);
const instance = z.enum(
  ["pretrial", "first", "appeal", "cassation", "enforcement", "other"],
  "Избери инстанция.",
);

/** The newest proceeding's court is shown where other firms see the project's address. */
async function syncCourt(
  tx: Parameters<
    Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
  >[0],
  organizationId: string,
  projectId: string,
) {
  const [latest] = await tx
    .select({ court: caseProceedings.court })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.projectId, projectId),
        eq(caseProceedings.organizationId, organizationId),
      ),
    )
    .orderBy(sql`${caseProceedings.position} desc`)
    .limit(1);
  await tx
    .update(projects)
    .set({ siteAddress: latest?.court ?? "", updatedAt: new Date() })
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.organizationId, organizationId),
      ),
    );
}

/** A new proceeding in the same case: an appeal, cassation or enforcement gets its own court and number. */
export async function addProceedingAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: z.uuid(),
        instance,
        court: text(120),
        caseNumber: text(60),
        panel: text(120),
        closeProceedingId: z.union([z.literal(""), z.uuid()]).optional(),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "manage");
    const db = getDatabase();
    await db.transaction(async (tx) => {
      const [{ next }] = (await tx
        .select({
          next: sql<number>`coalesce(max(${caseProceedings.position}), 0) + 1`,
        })
        .from(caseProceedings)
        .where(eq(caseProceedings.projectId, data.projectId))) as [
        { next: number },
      ];
      // Only the proceeding the lawyer picked is marked decided; parallel ones keep their status.
      if (data.closeProceedingId) {
        await tx
          .update(caseProceedings)
          .set({ status: "decided", updatedAt: new Date() })
          .where(
            and(
              eq(caseProceedings.id, data.closeProceedingId),
              eq(caseProceedings.projectId, data.projectId),
              eq(caseProceedings.organizationId, context.organizationId),
              eq(caseProceedings.status, "pending"),
            ),
          );
      }
      await tx.insert(caseProceedings).values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        position: Number(next),
        instance: data.instance,
        court: data.court,
        caseNumber: data.caseNumber,
        panel: data.panel,
      });
      await tx.insert(timelineEvents).values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        actorType: "staff",
        actorId: context.userId,
        eventType: "proceeding_added",
        visibility: "client",
        metadata: {
          instance: instanceLabels[data.instance],
          court: data.court,
          caseNumber: data.caseNumber,
        },
      });
      await syncCourt(tx, context.organizationId, data.projectId);
    });
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Производството не беше добавено.");
}

export async function updateProceedingAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        proceedingId: z.uuid(),
        instance,
        court: text(120),
        caseNumber: text(60),
        panel: text(120),
        status: z.enum(["pending", "suspended", "decided", "closed"]),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    const db = getDatabase();
    const [proceeding] = await db
      .select({ projectId: caseProceedings.projectId })
      .from(caseProceedings)
      .where(
        and(
          eq(caseProceedings.id, data.proceedingId),
          eq(caseProceedings.organizationId, context.organizationId),
        ),
      )
      .limit(1);
    if (!proceeding) throw new Error("Производството не е намерено.");
    await requireProjectCapability(context, proceeding.projectId, "manage");
    await db.transaction(async (tx) => {
      await tx
        .update(caseProceedings)
        .set({
          instance: data.instance,
          court: data.court,
          caseNumber: data.caseNumber,
          panel: data.panel,
          status: data.status,
          updatedAt: new Date(),
        })
        .where(eq(caseProceedings.id, data.proceedingId));
      await syncCourt(tx, context.organizationId, proceeding.projectId);
    });
    revalidatePath(`/app/projects/${proceeding.projectId}`);
  }, "Не беше запазено.");
}

export async function deleteProceedingAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const proceedingId = z.uuid().parse(formData.get("proceedingId"));
    const context = await requireTenantContext();
    const db = getDatabase();
    const [proceeding] = await db
      .select({ projectId: caseProceedings.projectId })
      .from(caseProceedings)
      .where(
        and(
          eq(caseProceedings.id, proceedingId),
          eq(caseProceedings.organizationId, context.organizationId),
        ),
      )
      .limit(1);
    if (!proceeding) throw new Error("Производството не е намерено.");
    await requireProjectCapability(context, proceeding.projectId, "manage");
    await db.transaction(async (tx) => {
      await tx
        .delete(caseProceedings)
        .where(eq(caseProceedings.id, proceedingId));
      await syncCourt(tx, context.organizationId, proceeding.projectId);
    });
    revalidatePath(`/app/projects/${proceeding.projectId}`);
  }, "Не беше изтрито.");
}

export async function setCaseKindAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: z.uuid(),
        caseKind: z.enum(caseKindValues),
        customKind: customKindField,
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "manage");
    const db = getDatabase();
    const kind = await resolveCaseKind(
      db,
      context.organizationId,
      data.caseKind,
      data.customKind,
    );
    await db
      .insert(caseDetails)
      .values({
        projectId: data.projectId,
        organizationId: context.organizationId,
        ...kind,
      })
      .onConflictDoUpdate({
        target: caseDetails.projectId,
        set: { ...kind, updatedAt: new Date() },
      });
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Не беше запазено.");
}

/** The firm's own case kinds, for the "Вид" select of a new case. */
export async function listCustomKindsAction(): Promise<string[]> {
  const context = await requireTenantContext();
  return listCustomKinds(context.organizationId);
}
