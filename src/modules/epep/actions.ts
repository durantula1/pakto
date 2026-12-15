"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { caseProceedings, epepActs, epepHearings } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import {
  requirePermission,
  requireProjectCapability,
} from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { EpepError } from "@/modules/epep/client";
import {
  attachEpepCase,
  checkFiling,
  findByIncoming,
  findCase,
  getLookupLists,
  kindIdByName,
  noFiling,
  syncProceeding,
} from "@/modules/epep/sync";

const searchSchema = z.object({
  courtId: z.coerce.number().int().positive("Избери съд."),
  caseKindId: z.coerce.number().int().positive("Избери вид дело."),
  regNumber: z.coerce
    .number()
    .int()
    .min(1, "Въведи номер на делото.")
    .max(9_999_999),
  regYear: z.coerce
    .number()
    .int()
    .min(2000, "Въведи година, например 2026.")
    .max(2100),
});
const linkSchema = searchSchema.extend({ proceedingId: z.uuid() });

async function ownProceeding(proceedingId: string) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Свързването с ЕПЕП е за адвокатски кантори.");
  const db = getDatabase();
  const [proceeding] = await db
    .select()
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
  return { context, proceeding, db };
}

/** The courts and case kinds for the form. */
export async function loadEpepListsAction(): Promise<
  ActionResult & {
    courts?: { id: number; name: string }[];
    kinds?: { id: number; name: string }[];
  }
> {
  try {
    await requireTenantContext();
    return await getLookupLists();
  } catch (cause) {
    return {
      error:
        cause instanceof EpepError
          ? cause.message
          : "Списъкът със съдилища не се зареди.",
    };
  }
}

export type EpepPreview = {
  gid: string;
  court: string;
  kind: string;
  number: string;
  judge: string | null;
  panel: string | null;
  formed: string | null;
  restricted: boolean;
};

/** Step 1: finds the case and shows what was found, without saving. */
export async function previewEpepCaseAction(
  formData: FormData,
): Promise<ActionResult & { preview?: EpepPreview }> {
  let preview: EpepPreview | undefined;
  const result = await attempt(async () => {
    const data = searchSchema
      .extend({ proceedingId: z.union([z.literal(""), z.uuid()]).optional() })
      .parse(Object.fromEntries(formData));
    if (data.proceedingId) await ownProceeding(data.proceedingId);
    else {
      // From the new-case form: no proceeding yet, only a law firm that may create cases.
      const context = await requireTenantContext();
      if (context.features.vertical !== "legal")
        throw new Error("Свързването с ЕПЕП е за адвокатски кантори.");
      await requirePermission(context, "projects.create");
    }
    const found = await findCase(data);
    if (!found)
      throw new Error(
        "Не намерихме такова дело в ЕПЕП. Провери съда, вида, номера и годината: един номер се повтаря при различните видове дела.",
      );
    preview = {
      gid: found.gid,
      court: found.courtName,
      kind: found.caseKindName,
      number: `${found.regNumber}/${found.regYear}`,
      judge: found.judgeReporter ?? null,
      panel:
        [found.departmentName, found.panelName].filter(Boolean).join(", ") ||
        null,
      formed: found.formationDate?.slice(0, 10) ?? null,
      restricted: Boolean(found.restrictedAccess),
    };
  }, "Търсенето в ЕПЕП не успя.");
  return result.error ? result : { preview };
}

/** Step 2: links the proceeding, fills court and number and reads hearings and acts. */
export async function linkEpepCaseAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = linkSchema.parse(Object.fromEntries(formData));
    const { context, proceeding } = await ownProceeding(data.proceedingId);
    const synced = await attachEpepCase({
      organizationId: context.organizationId,
      proceedingId: proceeding.id,
      courtId: data.courtId,
      caseKindId: data.caseKindId,
      regNumber: data.regNumber,
      regYear: data.regYear,
      linkedBy: context.userId,
    });
    if (!synced.ok)
      throw new Error(`Свързахме делото, но четенето не успя: ${synced.error}`);
    revalidatePath(`/app/projects/${proceeding.projectId}`);
    revalidatePath("/app/calendar");
  }, "Делото не беше свързано.");
}

/** "Обнови сега". */
export async function syncEpepCaseAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const proceedingId = z.uuid().parse(formData.get("proceedingId"));
    const { proceeding, db } = await ownProceeding(proceedingId);
    await db
      .update(caseProceedings)
      .set({ epepFailCount: 0 })
      .where(eq(caseProceedings.id, proceeding.id));
    const synced = await syncProceeding(proceeding.id);
    if (!synced.ok) throw new Error(synced.error);
    revalidatePath(`/app/projects/${proceeding.projectId}`);
    revalidatePath("/app/calendar");
  }, "Не успяхме да обновим от ЕПЕП.");
}

/** Stops the daily reading. Hearings already in the calendar stay. */
export async function unlinkEpepCaseAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const proceedingId = z.uuid().parse(formData.get("proceedingId"));
    const { proceeding, db } = await ownProceeding(proceedingId);
    await db.transaction(async (tx) => {
      await tx
        .update(caseProceedings)
        .set({
          epepCourtId: null,
          epepCaseKindId: null,
          epepRegNumber: null,
          epepRegYear: null,
          epepGid: null,
          epepJudge: null,
          epepLinkedBy: null,
          epepSyncedAt: null,
          epepSyncError: null,
          epepFailCount: 0,
          updatedAt: new Date(),
        })
        .where(eq(caseProceedings.id, proceeding.id));
      await tx
        .delete(epepHearings)
        .where(eq(epepHearings.proceedingId, proceeding.id));
      await tx.delete(epepActs).where(eq(epepActs.proceedingId, proceeding.id));
    });
    revalidatePath(`/app/projects/${proceeding.projectId}`);
  }, "Не беше премахнато.");
}

const filingSchema = z.object({
  proceedingId: z.uuid(),
  courtId: z.coerce.number().int().positive("Избери съд."),
  caseKindId: z
    .union([z.literal(""), z.coerce.number().int().positive()])
    .optional()
    .transform((value) => (value ? Number(value) : null)),
  docNumber: z.coerce
    .number()
    .int()
    .min(1, "Въведи входящия номер.")
    .max(99_999_999),
  docYear: z.coerce
    .number()
    .int()
    .min(2000, "Въведи година, например 2026.")
    .max(2100),
});

/**
 * "Още няма номер": the lawyer gives the incoming number of the filed claim. When ЕПЕП already shows the
 * case, it comes back for confirmation like a normal search; otherwise Pakto asks again twice a day.
 */
export async function watchEpepFilingAction(
  formData: FormData,
): Promise<
  ActionResult & { preview?: EpepPreview; watching?: boolean; kindId?: number }
> {
  let preview: EpepPreview | undefined;
  let watching = false;
  let kindId: number | undefined;
  const result = await attempt(async () => {
    const data = filingSchema.parse(Object.fromEntries(formData));
    const { context, proceeding, db } = await ownProceeding(data.proceedingId);
    const found = await findByIncoming(data);
    if (found.length === 1) {
      const item = found[0]!;
      kindId =
        data.caseKindId ?? (await kindIdByName(item.caseKindName)) ?? undefined;
      preview = {
        gid: item.gid,
        court: item.courtName,
        kind: item.caseKindName,
        number: `${item.regNumber}/${item.regYear}`,
        judge: item.judgeReporter ?? null,
        panel:
          [item.departmentName, item.panelName].filter(Boolean).join(", ") ||
          null,
        formed: item.formationDate?.slice(0, 10) ?? null,
        restricted: Boolean(item.restrictedAccess),
      };
      return;
    }
    await db
      .update(caseProceedings)
      .set({
        epepFilingCourtId: data.courtId,
        epepFilingKindId: data.caseKindId,
        epepFilingNumber: data.docNumber,
        epepFilingYear: data.docYear,
        epepFilingSince: new Date(),
        epepFilingCheckedAt: new Date(),
        epepFilingNote:
          found.length > 1
            ? `Намерихме ${found.length} дела с този входящ номер. Свържи правилното по номер на дело.`
            : null,
        epepLinkedBy: context.userId,
        updatedAt: new Date(),
      })
      .where(eq(caseProceedings.id, proceeding.id));
    watching = true;
    revalidatePath(`/app/projects/${proceeding.projectId}`);
    revalidatePath("/app");
  }, "Проверката в ЕПЕП не успя.");
  return result.error ? result : { preview, watching, kindId };
}

/** "Провери сега" for a filed claim. */
export async function checkEpepFilingAction(
  formData: FormData,
): Promise<ActionResult & { formed?: boolean }> {
  let formed = false;
  const result = await attempt(async () => {
    const proceedingId = z.uuid().parse(formData.get("proceedingId"));
    const { proceeding } = await ownProceeding(proceedingId);
    const checked = await checkFiling(proceeding.id);
    if (!checked.ok) throw new Error(checked.error);
    formed = checked.formed;
    revalidatePath(`/app/projects/${proceeding.projectId}`);
    revalidatePath("/app");
  }, "Проверката в ЕПЕП не успя.");
  if (result.error) return result;
  return { formed };
}

/** Stops waiting for the case of a filed claim. */
export async function cancelEpepFilingAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const proceedingId = z.uuid().parse(formData.get("proceedingId"));
    const { proceeding, db } = await ownProceeding(proceedingId);
    await db
      .update(caseProceedings)
      .set({ ...noFiling, updatedAt: new Date() })
      .where(eq(caseProceedings.id, proceeding.id));
    revalidatePath(`/app/projects/${proceeding.projectId}`);
    revalidatePath("/app");
  }, "Не беше спряно.");
}
