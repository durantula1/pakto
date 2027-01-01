"use server";

import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  organizations,
  paymentInstallments,
  projectReceipts,
  timelineEvents,
} from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { formatAmount } from "@/lib/money";
import { getPortalSession } from "@/modules/change-portal/session";
import { sofiaToUtc } from "@/lib/sofia-time";
import { sofiaToday } from "@/modules/finance/queries";
import { sendClientEmail } from "@/modules/notifications/client";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import { createOrRotatePortalLinkAction } from "@/modules/change-portal/staff-actions";
import { requireActiveProject } from "@/modules/projects/lifecycle";
import {
  correctReceiptAction,
  recordReceiptAction,
} from "@/modules/projects/operations";

/**
 * A law firm's fees, as simple as a list: a fee is a case installment with a name and an amount.
 * The firm can ask the client to confirm the open ones; the client says yes from the portal.
 */

const uuid = z.uuid();
const amount = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s/g, "").replace(",", "."))
  .pipe(
    z
      .string()
      .regex(
        /^\d{1,10}(\.\d{1,2})?$/,
        "Въведи сума, например 1200 или 1200,50.",
      ),
  )
  .refine((value) => Number(value) > 0, "Сумата трябва да е над нула.");

function refresh(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app/finance");
  revalidatePath("/app/fees");
}

export async function addFeeAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: uuid,
        title: z
          .string()
          .trim()
          .min(2, "Напиши за какво е хонорарът.")
          .max(180),
        amount,
        dueOn: z.union([z.literal(""), z.iso.date()]).optional(),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "payment");
    await requireActiveProject(context.organizationId, data.projectId, {
      allowCompleted: true,
    });
    const [organization] = await getDatabase()
      .select({ currency: organizations.defaultCurrency })
      .from(organizations)
      .where(eq(organizations.id, context.organizationId))
      .limit(1);
    await getDatabase()
      .insert(paymentInstallments)
      .values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        offerId: null,
        milestoneId: null,
        kind: "other",
        title: data.title,
        amount: data.amount,
        currency: organization?.currency ?? "EUR",
        dueOn: data.dueOn || sofiaToday(),
        hasDueDate: Boolean(data.dueOn),
        createdBy: context.userId,
      });
    refresh(data.projectId);
  }, "Хонорарът не беше добавен.");
}

/** The agreed date of payment, added, moved or (empty) taken away while the fee is unpaid. */
export async function setFeeDueDateAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: uuid,
        installmentId: uuid,
        dueOn: z.union([z.literal(""), z.iso.date()]),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "payment");
    await requireActiveProject(context.organizationId, data.projectId, {
      allowCompleted: true,
    });
    const added = sql`(${paymentInstallments.createdAt} at time zone 'Europe/Sofia')::date`;
    const [changed] = await getDatabase()
      .update(paymentInstallments)
      .set({
        dueOn: data.dueOn || added,
        hasDueDate: Boolean(data.dueOn),
        // A new date gets its own automatic reminder; a letter from the last day still counts.
        clientRemindedAt: sql`case when ${paymentInstallments.clientRemindedAt} > now() - interval '1 day' then ${paymentInstallments.clientRemindedAt} end`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(paymentInstallments.id, data.installmentId),
          eq(paymentInstallments.projectId, data.projectId),
          eq(paymentInstallments.organizationId, context.organizationId),
          isNull(paymentInstallments.offerId),
        ),
      )
      .returning({ id: paymentInstallments.id });
    if (!changed) throw new Error("Хонорарът не е намерен.");
    refresh(data.projectId);
  }, "Падежът не беше записан.");
}

/** "Платен": the whole rest of the fee, received today by bank transfer. */
export async function markFeePaidAction(
  formData: FormData,
): Promise<ActionResult> {
  const { projectId, installmentId } = z
    .object({ projectId: uuid, installmentId: uuid })
    .parse(Object.fromEntries(formData));
  return receiveFee(projectId, installmentId);
}

/** "Частично плащане": a sum up to what is left, on the day it came in. */
export async function recordFeePartAction(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({
      projectId: uuid,
      installmentId: uuid,
      amount,
      receivedOn: z.iso.date("Избери дата."),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Провери сумата." };
  const { projectId, installmentId, ...part } = parsed.data;
  return receiveFee(projectId, installmentId, part);
}

async function receiveFee(
  projectId: string,
  installmentId: string,
  part?: { amount: string; receivedOn: string },
): Promise<ActionResult> {
  const context = await requireTenantContext();
  const allowed = await attempt(async () => {
    await requireProjectCapability(context, projectId, "payment");
  }, "Плащането не беше записано.");
  if (allowed?.error) return allowed;
  const [row] = await getDatabase()
    .select({
      amount: paymentInstallments.amount,
      // Spelled out: in a query on one table drizzle writes a bare "id", which here would be the receipt's own.
      received: sql<string>`coalesce((select sum(r.amount) from app.project_receipts r where r.installment_id = "payment_installments"."id"), 0)::text`,
    })
    .from(paymentInstallments)
    .where(
      and(
        eq(paymentInstallments.id, installmentId),
        eq(paymentInstallments.projectId, projectId),
        eq(paymentInstallments.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!row) return { error: "Хонорарът не е намерен." };
  const rest = Number(row.amount) - Number(row.received);
  if (rest <= 0) return { error: "Хонорарът вече е платен." };
  if (part && Number(part.amount) > rest + 0.001)
    return {
      error: `По хонорара остават ${formatAmount(rest.toFixed(2))} €.`,
    };
  const form = new FormData();
  form.set("projectId", projectId);
  form.set("installmentId", installmentId);
  form.set("kind", "other");
  form.set("amount", part?.amount ?? rest.toFixed(2));
  form.set("method", "bank");
  form.set("receivedOn", part?.receivedOn ?? sofiaToday());
  form.set("allowOverpay", "1");
  const result = await recordReceiptAction(form);
  revalidatePath("/app/fees");
  return result;
}

/** "Отмени": a payment recorded by mistake stops counting; the right one is then recorded as usual. */
export async function cancelFeePaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  const { projectId, receiptId } = z
    .object({ projectId: uuid, receiptId: uuid })
    .parse(Object.fromEntries(formData));
  const form = new FormData();
  form.set("projectId", projectId);
  form.set("receiptId", receiptId);
  form.set("amount", "0");
  form.set("reason", "Записано по грешка");
  const result = await correctReceiptAction(form);
  revalidatePath("/app/fees");
  return result;
}

export async function deleteFeeAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { projectId, installmentId } = z
      .object({ projectId: uuid, installmentId: uuid })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, projectId, "payment");
    await getDatabase().transaction(async (tx) => {
      const [receipt] = await tx
        .select({ id: projectReceipts.id })
        .from(projectReceipts)
        .where(eq(projectReceipts.installmentId, installmentId))
        .limit(1);
      if (receipt)
        throw new Error(
          "По този хонорар е записвано плащане и не може да се изтрие.",
        );
      const [removed] = await tx
        .delete(paymentInstallments)
        .where(
          and(
            eq(paymentInstallments.id, installmentId),
            eq(paymentInstallments.projectId, projectId),
            eq(paymentInstallments.organizationId, context.organizationId),
            isNull(paymentInstallments.clientConfirmedAt),
          ),
        )
        .returning({ id: paymentInstallments.id });
      if (!removed)
        throw new Error("Потвърден от клиента хонорар не се изтрива.");
    });
    refresh(projectId);
  }, "Хонорарът не беше изтрит.");
}

/** Asks the client, by email, to confirm every fee of the case they have not confirmed yet. */
export async function requestFeeConfirmationAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { projectId } = z
      .object({ projectId: uuid })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, projectId, "payment");
    if (context.features.portalMode === "off")
      throw new Error("Клиентският портал е изключен в настройките.");
    const db = getDatabase();
    const where = and(
      eq(paymentInstallments.projectId, projectId),
      eq(paymentInstallments.organizationId, context.organizationId),
      isNull(paymentInstallments.offerId),
      isNull(paymentInstallments.clientConfirmedAt),
    );
    const open = await db
      .select({
        title: paymentInstallments.title,
        amount: paymentInstallments.amount,
        dueOn: paymentInstallments.dueOn,
        hasDueDate: paymentInstallments.hasDueDate,
      })
      .from(paymentInstallments)
      .where(where);
    if (!open.length)
      throw new Error("Няма хонорари, които чакат потвърждение.");
    // The client's personal link is made here if the case has none yet: one click, not two.
    const link = new FormData();
    link.set("projectId", projectId);
    const linked = await createOrRotatePortalLinkAction(link);
    if (linked?.error) throw new Error(linked.error);
    const total = open.reduce((sum, item) => sum + Number(item.amount), 0);
    const sent = await sendClientEmail(projectId, {
      subject: `Хонорар за потвърждение · ${formatAmount(total.toFixed(2))} €`,
      intro:
        "Моля, прегледайте хонорара по делото и го потвърдете от личния си линк.",
      facts: open.map(
        (item) =>
          [
            item.title,
            `${formatAmount(item.amount)} €${item.hasDueDate ? `, срок ${item.dueOn.split("-").reverse().join(".")}` : ""}`,
          ] as [string, string],
      ),
      cta: "Прегледайте и потвърдете",
      outsideCourt: {
        intro:
          "Моля, прегледайте хонорара по казуса и го потвърдете от личния си линк.",
      },
    });
    if (!sent)
      throw new Error(
        "Клиентът няма имейл. Добави го от бутона с името му горе вдясно.",
      );
    await db
      .update(paymentInstallments)
      .set({ confirmationRequestedAt: new Date(), updatedAt: new Date() })
      .where(where);
    await db.insert(timelineEvents).values({
      organizationId: context.organizationId,
      projectId,
      actorType: "staff",
      actorId: context.userId,
      eventType: "fees_sent",
      visibility: "client",
      metadata: { count: open.length, total: total.toFixed(2) },
    });
    refresh(projectId);
  }, "Хонорарът не беше изпратен.");
}

/**
 * "Напомни" in "Днес": a second letter about the fees of the case the client was asked to confirm and has
 * not, at most once a day. Fees not sent yet stay out of it.
 */
export async function remindFeeConfirmationAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { projectId } = z
      .object({ projectId: uuid })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, projectId, "payment");
    const db = getDatabase();
    const now = new Date();
    const open = await db
      .select({
        id: paymentInstallments.id,
        title: paymentInstallments.title,
        amount: paymentInstallments.amount,
        requestedAt: paymentInstallments.confirmationRequestedAt,
      })
      .from(paymentInstallments)
      .where(
        and(
          eq(paymentInstallments.projectId, projectId),
          eq(paymentInstallments.organizationId, context.organizationId),
          isNull(paymentInstallments.offerId),
          isNull(paymentInstallments.clientConfirmedAt),
          sql`${paymentInstallments.confirmationRequestedAt} is not null`,
        ),
      );
    if (!open.length) throw new Error("Клиентът вече е потвърдил.");
    // Claimed before sending, so two taps never send two letters.
    const claimed = await db
      .update(paymentInstallments)
      .set({ confirmationRequestedAt: now })
      .where(
        and(
          inArray(
            paymentInstallments.id,
            open.map((item) => item.id),
          ),
          lt(
            paymentInstallments.confirmationRequestedAt,
            sofiaToUtc(sofiaToday()),
          ),
        ),
      )
      .returning({ id: paymentInstallments.id });
    const ids = new Set(claimed.map((item) => item.id));
    const fees = open.filter((item) => ids.has(item.id));
    if (!fees.length) throw new Error("Клиентът вече получи писмо днес.");
    const intro = (matter: string) =>
      `${context.organizationName} Ви напомня, че очаква да потвърдите ${fees.length === 1 ? "хонорара" : "хонорарите"} по ${matter}.`;
    const sent = await sendClientEmail(projectId, {
      subject: "Напомняне: хонорар за потвърждение",
      intro: intro("делото"),
      facts: fees.map(
        (item) =>
          [item.title, `${formatAmount(item.amount)} €`] as [string, string],
      ),
      cta: "Прегледайте и потвърдете",
      outsideCourt: { intro: intro("казуса") },
    }).catch((cause) => {
      console.error("[fee-reminder]", cause);
      return false;
    });
    if (!sent) {
      // Nothing went out, so the next try must not be told to wait a day.
      for (const fee of fees)
        await db
          .update(paymentInstallments)
          .set({ confirmationRequestedAt: fee.requestedAt })
          .where(eq(paymentInstallments.id, fee.id));
      throw new Error(
        "Писмото не тръгна: клиентът няма имейл или активен линк.",
      );
    }
    await db.insert(timelineEvents).values({
      organizationId: context.organizationId,
      projectId,
      actorType: "staff",
      actorId: context.userId,
      eventType: "client_reminded",
      visibility: "internal",
      metadata: { title: fees.map((fee) => fee.title).join(", ") },
    });
    refresh(projectId);
    revalidatePath("/app");
  }, "Напомнянето не беше изпратено.");
}

/** The client confirms every fee the firm asked about. */
export async function confirmFeesAction(input: {
  projectPublicId: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const { projectPublicId } = z
      .object({ projectPublicId: z.uuid() })
      .parse(input);
    const session = await getPortalSession(projectPublicId);
    if (!session)
      throw new Error("Линкът е изтекъл. Отворете делото отново от имейла.");
    const db = getDatabase();
    const confirmed = await db
      .update(paymentInstallments)
      .set({ clientConfirmedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(paymentInstallments.projectId, session.projectId),
          eq(paymentInstallments.organizationId, session.organizationId),
          isNull(paymentInstallments.clientConfirmedAt),
          sql`${paymentInstallments.confirmationRequestedAt} is not null`,
        ),
      )
      .returning({ amount: paymentInstallments.amount });
    if (!confirmed.length) return;
    const total = confirmed.reduce((sum, item) => sum + Number(item.amount), 0);
    await db.insert(timelineEvents).values({
      organizationId: session.organizationId,
      projectId: session.projectId,
      actorType: "portal_contact",
      actorId: session.contactId,
      eventType: "fees_confirmed",
      visibility: "client",
      metadata: { count: confirmed.length, total: total.toFixed(2) },
    });
    await notifyProjectStaff(db, {
      organizationId: session.organizationId,
      projectId: session.projectId,
      eventType: "client_fees_confirmed",
      title: `${session.contactName} потвърди хонорара`,
      body: `${formatAmount(total.toFixed(2))} € · ${session.projectName}`,
      href: `/app/projects/${session.projectId}?tab=payments`,
    });
    revalidatePath(`/portal/${projectPublicId}`);
  }, "Потвърждението не беше записано.");
}
