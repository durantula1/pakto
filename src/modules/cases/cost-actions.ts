"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  caseCosts,
  caseDetails,
  paymentInstallments,
  projectDocuments,
  projectReceipts,
  projects,
} from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import {
  requireTenantContext,
  type TenantContext,
} from "@/lib/authz/tenant-context";
import { getCaseCosts } from "@/modules/cases/cost-queries";
import { COSTS_FOLDER, costKinds } from "@/modules/cases/costs";
import {
  cleanName,
  issueDocumentTicket,
  recordDocument,
  storeGeneratedDocument,
} from "@/modules/documents/operations";
import { loadCaseFacts, renderCostsList } from "@/modules/documents/templates";

/** "Разноски" of a case: kept by whoever records the fees (law firms only). */

const uuid = z.uuid();
const amountCents = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s/g, "").replace(",", "."))
  .pipe(
    z
      .string()
      .regex(
        /^\d{1,9}(\.\d{1,2})?$/,
        "Въведи сума, например 1200 или 1200,50.",
      ),
  )
  .transform((value) => Math.round(Number(value) * 100))
  .refine((value) => value > 0, "Сумата трябва да е над нула.");

async function costAccess(projectId: string): Promise<TenantContext> {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Разноските са за кантори.");
  await requireProjectCapability(context, projectId, "payment");
  const [project] = await getDatabase()
    .select({ status: projects.status })
    .from(projects)
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!project) throw new Error("Делото не е намерено.");
  if (project.status === "archived")
    throw new Error("Делото е в архива. Върни го, за да го променяш.");
  return context;
}

export async function requestCostDocumentAction(input: {
  projectId: string;
  name: string;
  size: number;
}): Promise<{ error?: string; ticket?: string }> {
  try {
    const data = z
      .object({
        projectId: uuid,
        name: z.string().min(1).max(200),
        size: z.number().int(),
      })
      .parse(input);
    const context = await costAccess(data.projectId);
    return {
      ticket: await issueDocumentTicket({
        organizationId: context.organizationId,
        projectId: data.projectId,
        name: data.name,
        size: data.size,
      }),
    };
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : "Качването не започна.",
    };
  }
}

/** Adds a cost or changes one. A new document arrives as an upload ticket and goes to the folder "Разноски". */
export async function saveCostAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: uuid,
        costId: z.union([z.literal(""), uuid]).optional(),
        kind: z.enum(
          Object.keys(costKinds) as [keyof typeof costKinds],
          "Избери вида.",
        ),
        title: z.string().trim().max(180),
        amount: amountCents,
        paidOn: z.union([z.literal(""), z.iso.date()]).optional(),
        documentId: z.union([z.literal(""), uuid]).optional(),
        ticket: z.string().max(2000).optional(),
        fileName: z.string().max(200).optional(),
      })
      .parse(Object.fromEntries(formData));
    if (data.kind === "other" && data.title.length < 2)
      throw new Error("Напиши за какво е разноската.");
    const context = await costAccess(data.projectId);
    const db = getDatabase();
    let documentId = data.documentId || null;
    if (documentId) {
      const [own] = await db
        .select({ id: projectDocuments.id })
        .from(projectDocuments)
        .where(
          and(
            eq(projectDocuments.id, documentId),
            eq(projectDocuments.organizationId, context.organizationId),
            eq(projectDocuments.projectId, data.projectId),
            isNull(projectDocuments.deletedAt),
          ),
        )
        .limit(1);
      if (!own) throw new Error("Документът не е намерен.");
    }
    if (data.ticket && data.fileName)
      documentId = (
        await recordDocument({
          organizationId: context.organizationId,
          projectId: data.projectId,
          ticket: data.ticket,
          folder: COSTS_FOLDER,
          name: data.fileName,
          userId: context.userId,
          clientVisible: false,
        })
      ).id;
    const values = {
      kind: data.kind,
      title: data.title || costKinds[data.kind],
      amountCents: data.amount,
      paidOn: data.paidOn || null,
      documentId,
    };
    if (data.costId) {
      const [changed] = await db
        .update(caseCosts)
        .set({ ...values, updatedAt: new Date() })
        .where(
          and(
            eq(caseCosts.id, data.costId),
            eq(caseCosts.organizationId, context.organizationId),
            eq(caseCosts.projectId, data.projectId),
          ),
        )
        .returning({ id: caseCosts.id });
      if (!changed) throw new Error("Разноската вече е изтрита.");
    } else
      await db.insert(caseCosts).values({
        ...values,
        organizationId: context.organizationId,
        projectId: data.projectId,
        createdBy: context.userId,
      });
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Разноската не беше записана.");
}

export async function deleteCostAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({ projectId: uuid, costId: uuid })
      .parse(Object.fromEntries(formData));
    const context = await costAccess(data.projectId);
    await getDatabase()
      .delete(caseCosts)
      .where(
        and(
          eq(caseCosts.id, data.costId),
          eq(caseCosts.organizationId, context.organizationId),
          eq(caseCosts.projectId, data.projectId),
        ),
      );
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Разноската не беше изтрита.");
}

/** A paid fee is also a cost of the client: copied with what was actually paid and the day of the last payment. */
export async function addFeeAsCostAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({ projectId: uuid, installmentId: uuid })
      .parse(Object.fromEntries(formData));
    const context = await costAccess(data.projectId);
    const db = getDatabase();
    const [fee] = await db
      .select({ title: paymentInstallments.title })
      .from(paymentInstallments)
      .where(
        and(
          eq(paymentInstallments.id, data.installmentId),
          eq(paymentInstallments.organizationId, context.organizationId),
          eq(paymentInstallments.projectId, data.projectId),
        ),
      )
      .limit(1);
    if (!fee) throw new Error("Хонорарът не е намерен.");
    const receipts = await db
      .select({
        amount: projectReceipts.amount,
        receivedOn: projectReceipts.receivedOn,
      })
      .from(projectReceipts)
      .where(
        and(
          eq(projectReceipts.installmentId, data.installmentId),
          eq(projectReceipts.organizationId, context.organizationId),
        ),
      )
      .orderBy(desc(projectReceipts.receivedOn));
    const cents = receipts.reduce(
      (sum, receipt) => sum + Math.round(Number(receipt.amount) * 100),
      0,
    );
    if (cents <= 0) throw new Error("Хонорарът още не е платен.");
    await db.insert(caseCosts).values({
      organizationId: context.organizationId,
      projectId: data.projectId,
      kind: "fee",
      title: fee.title,
      amountCents: cents,
      paidOn: receipts[0]!.receivedOn,
      createdBy: context.userId,
    });
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Разноската не беше записана.");
}

/** The Word list under чл. 80 ГПК from the costs of the case, saved into "Разноски". */
export async function createCostsListAction(input: {
  projectId: string;
}): Promise<{ error?: string; documentId?: string }> {
  try {
    const { projectId } = z.object({ projectId: uuid }).parse(input);
    const context = await costAccess(projectId);
    const [facts, { costs }] = await Promise.all([
      loadCaseFacts(context.organizationId, projectId, context.userId),
      getCaseCosts(context.organizationId, projectId),
    ]);
    if (!facts) return { error: "Делото не е намерено." };
    if (!costs.length) return { error: "Първо добави разноска." };
    const saved = await storeGeneratedDocument({
      organizationId: context.organizationId,
      projectId,
      folder: COSTS_FOLDER,
      name:
        cleanName(`Списък на разноските - ${facts.caseName}`).slice(0, 190) +
        ".docx",
      bytes: await renderCostsList(facts, costs),
      userId: context.userId,
    });
    await getDatabase()
      .update(caseDetails)
      .set({ costsListedAt: new Date() })
      .where(
        and(
          eq(caseDetails.organizationId, context.organizationId),
          eq(caseDetails.projectId, projectId),
        ),
      );
    revalidatePath(`/app/projects/${projectId}`);
    return { documentId: saved.id };
  } catch (cause) {
    console.error("[costs-list]", cause);
    return {
      error:
        cause instanceof Error && /[а-я]/i.test(cause.message)
          ? cause.message
          : "Списъкът не беше създаден.",
    };
  }
}
