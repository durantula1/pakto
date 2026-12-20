"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  changeOrderRevisions,
  changeOrders,
  offerAcceptances,
  projectMilestones,
  stageAcceptances,
  paymentClaims,
  paymentDisputes,
  paymentInstallments,
  portalDecisions,
  portalSessions,
  projectContacts,
  projectReceipts,
  timelineEvents,
} from "@/db/schema";
import { escapeHtml, maskEmail, projectSubject, sendEmail } from "@/lib/email/send";
import { getPublicEnvironment } from "@/lib/env/public";
import { clientIp } from "@/lib/http/client-ip";
import { createDisputeToken, getDisputeTarget, parseDisputeToken } from "@/modules/change-portal/dispute";
import { clientProjects, getPortalSession, isOrganizationStaff } from "@/modules/change-portal/session";
import { checkOtp, consumeOtp, issueOtp } from "@/modules/change-portal/verification";
import { getPdfDocumentMeta, renderChangePdf } from "@/modules/pdf/render";
import { notifyProjectStaff, notifyUsers, projectStaffIds } from "@/modules/notifications/staff";
import { parseSignature, removeSignature, storeSignature } from "@/modules/change-portal/signature";
import { applyApprovedChange, applyApprovedOffer } from "@/modules/change-orders/approval";
import { sofiaToday } from "@/modules/finance/queries";
import { getProjectState } from "@/modules/projects/state";
import { latestStageHandover, makeStagePaymentsDue } from "@/modules/projects/stage-acceptance";
import { formatAmount } from "@/lib/money";
import { capturePortalEvent } from "@/lib/analytics/posthog-server";
import { currencySymbol } from "@/lib/money";
import { dateWithTime } from "@/lib/dates";

const decisionSchema = z.object({
  projectPublicId: z.uuid(),
  changeOrderId: z.uuid(),
  revisionId: z.coerce.number().int().positive(),
  decision: z.enum(["approved", "declined", "changes_requested"]),
  typedName: z.string().trim().min(2, "Въведете името си.").max(160),
  comment: z.string().trim().max(2000).optional(),
  signature: z.string().max(400_000).optional(),
});

export type DecisionState = { error?: string; otpId?: string; sentTo?: string };

const decisionLabels = { approved: "Одобрявате", declined: "Отказвате", changes_requested: "Искате промяна по" } as const;

async function decisionContext(data: z.infer<typeof decisionSchema>) {
  if (data.decision === "changes_requested" && !data.comment) throw new Error("Опишете накратко какво да се промени.");
  const session = await getPortalSession(data.projectPublicId);
  if (!session || session.contactRole !== "approver") throw new Error("Решението може да вземе само одобряващият, посочен от фирмата.");
  if (session.projectStatus !== "active") throw new Error("Проектът е приключен. Свържете се с фирмата.");
  if (session.portalMode !== "full") throw new Error("Офертите се договарят директно с фирмата. Свържете се с тях.");
  // The decision code goes to the contact's email, so the first decision also confirms it.
  if (!session.contactEmail) throw new Error("Първо потвърдете имейла си.");
  if (await isOrganizationStaff(session.organizationId)) {
    const [change] = await getDatabase().select({ id: changeOrders.id }).from(changeOrders)
      .where(and(eq(changeOrders.id, data.changeOrderId), eq(changeOrders.projectId, session.projectId))).limit(1);
    await getDatabase().insert(timelineEvents).values({
      organizationId: session.organizationId, projectId: session.projectId, changeOrderId: change?.id ?? null,
      actorType: "portal_contact", actorId: session.contactId, eventType: "portal_staff_session_blocked", visibility: "internal", metadata: { decision: data.decision, changeOrderId: data.changeOrderId },
    });
    throw new Error("Излез от служебния профил, за да вземеш решение като клиент.");
  }
  return session;
}

async function pendingRevision(tx: Pick<ReturnType<typeof getDatabase>, "select">, projectId: string, changeOrderId: string, revisionId: number) {
  const [revision] = await tx
    .select({
      id: changeOrderRevisions.id,
      status: changeOrderRevisions.status,
      contentHash: changeOrderRevisions.contentHash,
      changeOrderId: changeOrderRevisions.changeOrderId,
      title: changeOrderRevisions.title,
      revisionNumber: changeOrderRevisions.revisionNumber,
      total: changeOrderRevisions.total,
      currency: changeOrderRevisions.currency,
      responseDueAt: changeOrderRevisions.responseDueAt,
      currentRevisionId: changeOrders.currentRevisionId,
      documentKind: changeOrders.documentKind,
    })
    .from(changeOrderRevisions)
    .innerJoin(changeOrders, eq(changeOrders.id, changeOrderRevisions.changeOrderId))
    .where(and(
      eq(changeOrderRevisions.id, revisionId),
      eq(changeOrderRevisions.changeOrderId, changeOrderId),
      eq(changeOrders.projectId, projectId),
    ))
    .for("update")
    .limit(1);
  if (revision?.status === "superseded") throw new Error("Фирмата обнови офертата. Презаредете страницата, за да видите последната версия.");
  if (!revision?.contentHash || revision.currentRevisionId !== revision.id || !["sent", "viewed"].includes(revision.status)) throw new Error("Тази версия вече не очаква решение.");
  // The daily job may not have run yet; the validity date on the document is what counts.
  if (revision.responseDueAt && revision.responseDueAt < new Date()) throw new Error("Срокът за решение по тази версия изтече. Презаредете страницата.");
  return { ...revision, contentHash: revision.contentHash };
}

export async function requestDecisionCodeAction(_: DecisionState, formData: FormData): Promise<DecisionState> {
  try {
    const data = decisionSchema.parse(Object.fromEntries(formData));
    const session = await decisionContext(data);
    const revision = await pendingRevision(getDatabase(), session.projectId, data.changeOrderId, data.revisionId);
    const otpId = await issueOtp({
      sessionId: session.id,
      contactId: session.contactId,
      purpose: "decision",
      email: session.contactEmail!,
      revisionId: revision.id,
      decision: data.decision,
      ip: clientIp(await headers()),
      summary: `${decisionLabels[data.decision]} „${revision.title}“, версия ${revision.revisionNumber}, ${formatAmount(revision.total)} ${currencySymbol(revision.currency)}.`,
    });
    return { otpId, sentTo: maskEmail(session.contactEmail!) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Кодът не беше изпратен. Опитайте отново." };
  }
}

export async function submitPortalDecisionAction(_: DecisionState, formData: FormData): Promise<DecisionState> {
  const parsed = decisionSchema.extend({ otpId: z.uuid(), code: z.string().trim().regex(/^\d{6}$/, "Кодът е 6 цифри."), idempotencyKey: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  let session: Awaited<ReturnType<typeof decisionContext>>;
  let decisionId: number | undefined;
  let signature: { path: string; sha256: string } | null = null;
  try {
    session = await decisionContext(data);
    const otp = await checkOtp({ otpId: data.otpId, code: data.code, sessionId: session.id, contactId: session.contactId, purpose: "decision" });
    if (otp.revisionId !== data.revisionId || otp.decision !== data.decision) return { error: "Този код е за друго решение. Поискайте нов." };
    const requestHeaders = await headers();
    const ip = clientIp(requestHeaders);
    // The drawing is stored first so the decision row can point at it; a failed decision removes it again.
    if (data.decision === "approved" && data.signature) signature = await storeSignature({ organizationId: session.organizationId, revisionId: data.revisionId, key: data.idempotencyKey, bytes: parseSignature(data.signature) });
    decisionId = await submitDecision(session, data, otp, ip, requestHeaders.get("user-agent"), signature);
    if (!decisionId && signature) signature = null; // a replayed submission already references this file
  } catch (cause) {
    if (signature) await removeSignature(signature.path);
    return { error: cause instanceof Error ? cause.message : "Решението не беше записано. Опитайте отново." };
  }

  // The PDF receipt is rendered and emailed after the response, so the redirect does not wait for it.
  if (decisionId) { const id = decisionId; after(() => sendDecisionReceipt(id).catch((cause) => console.error("[portal-receipt]", cause))); }
  if (decisionId) capturePortalEvent(`offer_${data.decision}`, { organizationId: session.organizationId, projectId: session.projectId, changeOrderId: data.changeOrderId });
  revalidatePath("/app/notifications");
  revalidatePath(`/app/projects/${session.projectId}`);
  revalidatePath(`/app/offers/${data.changeOrderId}`);
  revalidatePath(`/portal/${data.projectPublicId}`);
  revalidatePath(`/portal/${data.projectPublicId}/changes/${data.changeOrderId}`);
  // A client with several projects lands on their dashboard, which the code has just opened.
  if (session.clientId && (await clientProjects(session.clientId)).length > 1) redirect(`/portal?decision=${data.decision}`);
  redirect(`/portal/${data.projectPublicId}/changes/${data.changeOrderId}?decision=${data.decision}`);
}

/**
 * A code the client entered proves the email: the contact becomes confirmed (the first decision does
 * what a separate "confirm your email" step did), and a client session opens all their projects.
 */
async function confirmedByCode(
  tx: Parameters<Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]>[0],
  session: NonNullable<Awaited<ReturnType<typeof getPortalSession>>>,
  email: string,
  ip: string | null,
) {
  if (session.clientId && !session.unlocked) {
    await tx.update(portalSessions).set({ verifiedAt: new Date() }).where(eq(portalSessions.id, session.id));
  }
  if (session.contactEmailVerifiedAt) return;
  const now = new Date();
  await tx.execute(sql`select set_config('app.contact_change', 'client', true)`);
  await tx.update(projectContacts).set({ email, emailVerifiedAt: now, lockedAt: now }).where(eq(projectContacts.id, session.contactId));
  await tx.insert(timelineEvents).values({
    organizationId: session.organizationId, projectId: session.projectId, actorType: "portal_contact", actorId: session.contactId,
    eventType: "contact_verified", visibility: "client", metadata: { email: maskEmail(email), ip },
  });
  await notifyProjectStaff(tx, {
    organizationId: session.organizationId, projectId: session.projectId, eventType: "contact_verified",
    title: `${session.contactName} потвърди имейл ${maskEmail(email)}`,
    body: "Кодовете за решенията ще идват на този имейл. Ако имейлът не е на клиента, отвори „Достъп на клиента“ и избери „Отмени потвърждението“.",
    href: `/app/projects/${session.projectId}?panel=client`,
  });
}

async function submitDecision(
  session: NonNullable<Awaited<ReturnType<typeof getPortalSession>>>,
  data: z.infer<typeof decisionSchema> & { idempotencyKey: string },
  otp: { id: string; email: string },
  ip: string | null,
  userAgent: string | null,
  signature: { path: string; sha256: string } | null,
) {
  return getDatabase().transaction(async (transaction) => {
    const existing = await transaction
      .select({ id: portalDecisions.id })
      .from(portalDecisions)
      .where(eq(portalDecisions.idempotencyKey, data.idempotencyKey))
      .limit(1)
      .then((rows) => rows[0]);
    if (existing) return undefined;

    const revision = await pendingRevision(transaction, session.projectId, data.changeOrderId, data.revisionId);
    await consumeOtp(transaction, otp.id);
    await confirmedByCode(transaction, session, otp.email, ip);

    const [inserted] = await transaction
      .insert(portalDecisions)
      .values({
        revisionId: revision.id,
        projectContactId: session.contactId,
        portalSessionId: session.id,
        decision: data.decision,
        comment: data.comment || null,
        typedName: data.typedName,
        consentTextVersion: signature ? "bg-v3-2026-09-24-signature" : "bg-v4-2026-09-27-name-otp",
        signatureStoragePath: signature?.path ?? null,
        signatureSha256: signature?.sha256 ?? null,
        revisionContentHash: revision.contentHash,
        idempotencyKey: data.idempotencyKey,
        otpId: otp.id,
        verifiedEmail: otp.email,
        ip,
        userAgent,
      })
      .onConflictDoNothing()
      .returning({ id: portalDecisions.id });
    if (!inserted) return undefined;
    await transaction
      .update(changeOrderRevisions)
      .set({ status: data.decision })
      .where(eq(changeOrderRevisions.id, revision.id));
    await transaction
      .update(changeOrders)
      .set({
        lifecycleStatus:
          data.decision === "changes_requested" ? "open" : "resolved",
        // The approved version comes into force; an earlier approved one stays approved in the history.
        ...(data.decision === "approved" ? { approvedRevisionId: revision.id } : {}),
        updatedAt: new Date(),
      })
      .where(eq(changeOrders.id, revision.changeOrderId));
    if (data.decision === "approved" && revision.documentKind === "offer") {
      await applyApprovedOffer(transaction, { organizationId: session.organizationId, projectId: session.projectId, offerId: revision.changeOrderId, revisionId: revision.id, approvedAt: new Date() });
    }
    if (data.decision === "approved" && revision.documentKind === "change") {
      const [baseline] = await transaction.select({ offerId: changeOrders.baselineOfferId }).from(changeOrders).where(eq(changeOrders.id, revision.changeOrderId)).limit(1);
      if (baseline?.offerId) await applyApprovedChange(transaction, { organizationId: session.organizationId, projectId: session.projectId, changeOrderId: revision.changeOrderId, offerId: baseline.offerId, revisionId: revision.id, approvedAt: new Date() });
    }
    await transaction.insert(timelineEvents).values({
      organizationId: session.organizationId,
      projectId: session.projectId,
      changeOrderId: revision.changeOrderId,
      revisionId: revision.id,
      actorType: "portal_contact",
      actorId: session.contactId,
      eventType: `decision_${data.decision}`,
      visibility: "client",
      metadata: { typedName: data.typedName, comment: data.comment || null, signatureSha256: signature?.sha256 ?? null },
    });
    await notifyProjectStaff(transaction, {
      organizationId: session.organizationId, projectId: session.projectId,
      eventType: `decision_${data.decision}`,
      title: `${data.decision === "approved" ? "Клиентът одобри" : data.decision === "declined" ? "Клиентът отказа" : "Клиентът поиска промяна по"} „${revision.title}“`,
      body: data.comment || null, href: `/app/offers/${data.changeOrderId}`,
    });
    return inserted.id;
  });
}

export async function disputeDecisionAction(_: DecisionState, formData: FormData): Promise<DecisionState> {
  const data = z.object({ token: z.string().min(10).max(200), reason: z.string().trim().max(1000).optional() }).safeParse(Object.fromEntries(formData));
  const decisionId = data.success ? parseDisputeToken(data.data.token) : null;
  if (!data.success || !decisionId) return { error: "Линкът за оспорване вече не работи. Свържете се с фирмата." };
  const target = await getDisputeTarget(decisionId);
  if (!target) return { error: "Решението не е намерено." };
  if (target.accessRevoked && !target.disputed) return { error: `Достъпът ви до този проект е спрян. Свържете се с ${target.organizationName}.` };
  if (!target.disputed) {
    const ip = clientIp(await headers());
    await getDatabase().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`dispute:${target.revisionId}`}))`);
      const [existing] = await tx.select({ id: timelineEvents.id }).from(timelineEvents)
        .where(and(eq(timelineEvents.revisionId, target.revisionId), eq(timelineEvents.eventType, "decision_disputed"))).limit(1);
      if (existing) return;
      await tx.insert(timelineEvents).values({
        organizationId: target.organizationId,
        projectId: target.projectId,
        changeOrderId: target.changeOrderId,
        revisionId: target.revisionId,
        actorType: "portal_contact",
        actorId: target.projectContactId,
        eventType: "decision_disputed",
        visibility: "client",
        metadata: { decisionId, reason: data.data.reason || null, ip },
      });
      await notifyProjectStaff(tx, {
        organizationId: target.organizationId, projectId: target.projectId,
        eventType: "decision_disputed", title: "Клиентът оспори решение", body: data.data.reason || "Клиентът твърди, че не е взел това решение.", href: `/app/offers/${target.changeOrderId}`,
      });
    });
    revalidatePath(`/app/offers/${target.changeOrderId}`);
    revalidatePath("/app/notifications");
  }
  redirect(`/portal/dispute/${data.data.token}?done=1`);
}

const decisionReceiptLabels = { approved: "Одобрено", declined: "Отказано", changes_requested: "Поискана промяна" } as const;

async function sendDecisionReceipt(decisionId: number) {
  const [row] = await getDatabase()
    .select({
      decision: portalDecisions.decision,
      typedName: portalDecisions.typedName,
      verifiedEmail: portalDecisions.verifiedEmail,
      ip: portalDecisions.ip,
      createdAt: portalDecisions.createdAt,
      contentHash: portalDecisions.revisionContentHash,
      signatureSha256: portalDecisions.signatureSha256,
      revisionId: changeOrderRevisions.id,
      revisionNumber: changeOrderRevisions.revisionNumber,
      title: changeOrderRevisions.title,
      total: changeOrderRevisions.total,
      currency: changeOrderRevisions.currency,
      changeOrderId: changeOrderRevisions.changeOrderId,
    })
    .from(portalDecisions)
    .innerJoin(changeOrderRevisions, eq(changeOrderRevisions.id, portalDecisions.revisionId))
    .where(eq(portalDecisions.id, decisionId))
    .limit(1);
  if (!row?.verifiedEmail) return;
  const document = await getPdfDocumentMeta(row.changeOrderId);
  const pdf = document ? await renderChangePdf(document, row.revisionId) : null;
  const disputeUrl = `${getPublicEnvironment().NEXT_PUBLIC_APP_URL}/portal/dispute/${createDisputeToken(decisionId)}`;
  const when = dateWithTime.format(row.createdAt);
  const facts = [
    [document?.kind === "change" ? "Промяна" : "Оферта", `${row.title}, версия ${row.revisionNumber}`],
    ["Сума", `${formatAmount(row.total)} ${currencySymbol(row.currency)}`],
    ["Решение", decisionReceiptLabels[row.decision]],
    ["Име", row.typedName],
    ...(row.signatureSha256 ? [["Ръкописно потвърждение", "Вижте го в приложения PDF"]] : []),
    ["Време", when],
    ["IP адрес", row.ip ?? "—"],
    ["Отпечатък", row.contentHash],
  ];
  await sendEmail({
    kind: "decision_receipt",
    to: row.verifiedEmail,
    subject: projectSubject(document?.projectName, `Разписка: ${decisionReceiptLabels[row.decision]} — ${row.title}`),
    text: `${facts.map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nАко решението не е Ваше или е взето по грешка, можете да го оспорите тук: ${disputeUrl}`,
    html: `<p>Записахме следното Ваше решение${document ? ` към ${escapeHtml(document.organizationName)}` : ""}:</p><table style="border-collapse:collapse">${facts.map(([label, value]) => `<tr><td style="padding:4px 12px 4px 0;color:#6d6d68">${escapeHtml(label!)}</td><td style="padding:4px 0;word-break:break-all">${escapeHtml(value!)}</td></tr>`).join("")}</table><p>Прилагаме PDF на точно тази версия. Запазете този имейл — той е Вашето независимо копие.</p><p>Ако решението не е Ваше или е взето по грешка, <a href="${disputeUrl}" style="color:#c2371f;font-weight:600">оспорете го тук</a>.</p>`,
    attachments: pdf ? [{ filename: pdf.filename, content: pdf.buffer }] : undefined,
  });
}

export async function disputePaymentAction(formData: FormData): Promise<{ error?: string }> {
  const parsed = z.object({ projectPublicId: z.uuid(), receiptId: z.uuid(), reason: z.string().trim().min(5, "Опишете накратко какво не е вярно.").max(1000) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  const session = await getPortalSession(data.projectPublicId);
  if (!session) return { error: "Сесията изтече. Отворете отново линка от имейла." };
  // Like "Платих": the approver answers for the money, an observer only watches.
  if (session.contactRole !== "approver") return { error: "Плащане може да оспори само одобряващият, посочен от фирмата." };
  if (session.projectStatus === "archived") return { error: "Проектът е приключен. Свържете се директно с фирмата." };
  if (await isOrganizationStaff(session.organizationId)) return { error: "Излез от служебния профил, за да действаш като клиент." };
  try {
    await getDatabase().transaction(async (tx) => {
      const [receipt] = await tx.select({ id: projectReceipts.id, amount: projectReceipts.amount, offerId: projectReceipts.offerId }).from(projectReceipts)
        .where(and(eq(projectReceipts.id, data.receiptId), eq(projectReceipts.projectId, session.projectId), eq(projectReceipts.organizationId, session.organizationId)))
        .for("update")
        .limit(1);
      // A corrected amount can be disputed too; a reversal (negative) cannot.
      if (!receipt || Number(receipt.amount) <= 0) throw new Error("Плащането не може да се оспори.");
      const [correction] = await tx.select({ id: projectReceipts.id }).from(projectReceipts)
        .where(eq(projectReceipts.correctionOfId, receipt.id)).limit(1);
      if (correction) throw new Error("Това плащане вече е коригирано.");
      // One open dispute per receipt; after the company answers, the client can dispute again.
      const [existing] = await tx.select({ id: paymentDisputes.id }).from(paymentDisputes)
        .where(and(eq(paymentDisputes.receiptId, receipt.id), eq(paymentDisputes.status, "open"))).limit(1);
      if (existing) return;
      const [dispute] = await tx.insert(paymentDisputes).values({ organizationId: session.organizationId, projectId: session.projectId, receiptId: receipt.id, projectContactId: session.contactId, reason: data.reason }).returning({ id: paymentDisputes.id });
      await tx.insert(timelineEvents).values({ organizationId: session.organizationId, projectId: session.projectId, changeOrderId: receipt.offerId, actorType: "portal_contact", actorId: session.contactId, eventType: "payment_disputed", visibility: "client", metadata: { receiptId: receipt.id, reason: data.reason } });
      const handlers = await projectStaffIds(tx, session.organizationId, session.projectId, "payments.record");
      await notifyUsers(tx, handlers, { organizationId: session.organizationId, projectId: session.projectId, eventType: "payment_disputed", title: `${session.contactName} оспори плащане от ${formatAmount(receipt.amount)} €`, body: data.reason, href: `/app/projects/${session.projectId}?tab=payments#dispute-${dispute!.id}` });
    });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Оспорването не беше записано. Опитайте отново." };
  }
  revalidatePath(`/portal/${data.projectPublicId}`);
  redirect(`/portal/${data.projectPublicId}?payment=disputed#payments`);
}

/**
 * "I paid": the client reports a payment (typically a bank transfer). The company confirms it, which
 * records the receipt, or answers why it cannot find it. Only the approving contact can report one; observers only follow along.
 */
export async function claimPaymentAction(formData: FormData): Promise<{ error?: string }> {
  const parsed = z.object({
    projectPublicId: z.uuid(),
    installmentId: z.union([z.literal(""), z.uuid()]).optional(),
    offerId: z.union([z.literal(""), z.uuid()]).optional(),
    amount: z.coerce.number().positive("Въведете сумата.").max(999999999),
    method: z.enum(["cash", "bank", "card", "other"]),
    paidOn: z.iso.date("Изберете дата.").refine((day) => day <= sofiaToday(), "Датата на плащането не може да е в бъдещето."),
    note: z.string().trim().max(500).optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  const session = await getPortalSession(data.projectPublicId);
  if (!session) return { error: "Сесията изтече. Отворете отново линка от имейла." };
  if (session.projectStatus === "archived") return { error: "Проектът е приключен. Свържете се директно с фирмата." };
  if (session.contactRole !== "approver") return { error: "Плащане може да съобщи само одобряващият, посочен от фирмата." };
  if (await isOrganizationStaff(session.organizationId)) return { error: "Излез от служебния профил, за да действаш като клиент." };
  try {
    await getDatabase().transaction(async (tx) => {
      let offerId = data.offerId || null;
      if (data.installmentId) {
        const [installment] = await tx.select({ offerId: paymentInstallments.offerId }).from(paymentInstallments)
          .where(and(eq(paymentInstallments.id, data.installmentId), eq(paymentInstallments.projectId, session.projectId))).limit(1);
        if (!installment) throw new Error("Вноската не е намерена.");
        offerId = installment.offerId;
      } else if (offerId) {
        const [offer] = await tx.select({ id: changeOrders.id }).from(changeOrders)
          .where(and(eq(changeOrders.id, offerId), eq(changeOrders.projectId, session.projectId), eq(changeOrders.documentKind, "offer"))).limit(1);
        if (!offer) throw new Error("Офертата не е намерена.");
      }
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.projectId}::text))`);
      const [twin] = await tx.select({ id: paymentClaims.id }).from(paymentClaims).where(and(
        eq(paymentClaims.projectId, session.projectId), eq(paymentClaims.projectContactId, session.contactId), eq(paymentClaims.amount, data.amount.toFixed(2)),
        eq(paymentClaims.paidOn, data.paidOn), data.installmentId ? eq(paymentClaims.installmentId, data.installmentId) : isNull(paymentClaims.installmentId),
        sql`${paymentClaims.createdAt} > now() - interval '1 minute'`,
      )).limit(1);
      if (twin) throw new Error("Вече изпратихте това плащане. Фирмата ще го потвърди.");
      // The client never owes more than what is left of the agreement, whatever the plan says.
      if (offerId) {
        const offerState = (await getProjectState(session.organizationId, session.projectId))?.offers.find((item) => item.id === offerId);
        if (offerState?.inForce && Math.round(data.amount * 100) > Number(offerState.remainingMinor)) {
          throw new Error(offerState.remainingMinor > 0n ? `По тази оферта остават ${formatAmount(Number(offerState.remainingMinor) / 100)} €. Въведете по-малка сума.` : "Тази оферта е платена изцяло.");
        }
      }
      const [pending] = await tx.select({ total: sql<number>`count(*)::int` }).from(paymentClaims)
        .where(and(eq(paymentClaims.projectId, session.projectId), eq(paymentClaims.status, "pending")));
      if ((pending?.total ?? 0) >= 10) throw new Error("Няколко ваши плащания още чакат фирмата. Изчакайте да ги потвърди.");
      await tx.insert(paymentClaims).values({
        organizationId: session.organizationId, projectId: session.projectId, offerId, installmentId: data.installmentId || null,
        projectContactId: session.contactId, amount: data.amount.toFixed(2), currency: "EUR", method: data.method, paidOn: data.paidOn, note: data.note || null,
      });
      await tx.insert(timelineEvents).values({ organizationId: session.organizationId, projectId: session.projectId, changeOrderId: offerId, actorType: "portal_contact", actorId: session.contactId, eventType: "payment_claimed", visibility: "client", metadata: { amount: data.amount.toFixed(2), paidOn: data.paidOn } });
      await notifyProjectStaff(tx, {
        organizationId: session.organizationId, projectId: session.projectId, eventType: "payment_claimed", permission: "payments.record",
        title: `${session.contactName} отбеляза плащане: ${formatAmount(data.amount)} €`,
        body: data.note || "Провери получената сума и я потвърди.",
        href: `/app/projects/${session.projectId}?tab=payments`,
      });
    });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Плащането не беше отбелязано. Опитайте отново." };
  }
  capturePortalEvent("payment_claimed", { organizationId: session.organizationId, projectId: session.projectId, method: data.method, installment: !!data.installmentId });
  revalidatePath(`/portal/${data.projectPublicId}`);
  revalidatePath(`/app/projects/${session.projectId}`);
  return {};
}

/** Who may answer a handover: the approver, with a confirmed email, on an active project, not a signed-in employee. */
async function acceptanceSession(projectPublicId: string) {
  const session = await getPortalSession(projectPublicId);
  if (!session || session.contactRole !== "approver") throw new Error("Работата може да приеме само одобряващият, посочен от фирмата.");
  if (!session.contactEmailVerifiedAt || !session.contactEmail) throw new Error("Първо потвърдете имейла си.");
  if (session.projectStatus !== "active") throw new Error("Проектът е приключен. Свържете се с фирмата.");
  if (await isOrganizationStaff(session.organizationId)) throw new Error("Излез от служебния профил, за да действаш като клиент.");
  return session;
}

/**
 * Accepting the work is signed with a code sent to the approver's confirmed email, like a decision on an offer:
 * whoever holds a forwarded link could otherwise accept it with any typed name. Remarks need no code.
 */
export async function requestAcceptanceCodeAction(formData: FormData): Promise<{ error?: string; otpId?: string; sentTo?: string }> {
  const parsed = z.object({ projectPublicId: z.uuid(), offerId: z.uuid(), typedName: z.string().trim().max(160).optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  if (!data.typedName || data.typedName.length < 2) return { error: "Въведете името си." };
  try {
    const session = await acceptanceSession(data.projectPublicId);
    const [offer] = await getDatabase().select({ title: changeOrderRevisions.title }).from(changeOrders)
      .innerJoin(changeOrderRevisions, eq(changeOrderRevisions.id, changeOrders.approvedRevisionId))
      .where(and(eq(changeOrders.id, data.offerId), eq(changeOrders.projectId, session.projectId))).limit(1);
    if (!offer) return { error: "Офертата не е намерена." };
    const otpId = await issueOtp({
      sessionId: session.id,
      contactId: session.contactId,
      purpose: "acceptance",
      email: session.contactEmail!,
      ip: clientIp(await headers()),
      summary: `Приемане на работата по „${offer.title}“ от ${data.typedName}.`,
    });
    return { otpId, sentTo: maskEmail(session.contactEmail!) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Кодът не беше изпратен. Опитайте отново." };
  }
}

/**
 * The client's answer to "please accept the work": accepted (with their typed name and the emailed code)
 * or a list of issues for the company to fix.
 */
export async function answerAcceptanceAction(formData: FormData): Promise<{ error?: string }> {
  const parsed = z.object({
    projectPublicId: z.uuid(),
    offerId: z.uuid(),
    answer: z.enum(["accepted", "issues"]),
    typedName: z.string().trim().max(160).optional(),
    note: z.string().trim().max(2000).optional(),
    otpId: z.uuid().optional(),
    code: z.string().trim().optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  if (data.answer === "accepted" && (!data.typedName || data.typedName.length < 2)) return { error: "Въведете името си." };
  if (data.answer === "accepted" && (!data.otpId || !/^\d{6}$/.test(data.code ?? ""))) return { error: "Въведете 6-цифрения код от имейла." };
  if (data.answer === "issues" && (!data.note || data.note.length < 5)) return { error: "Опишете забележките си." };
  let session: Awaited<ReturnType<typeof acceptanceSession>>;
  try {
    session = await acceptanceSession(data.projectPublicId);
    if (data.answer === "accepted") await checkOtp({ otpId: data.otpId!, code: data.code!, sessionId: session.id, contactId: session.contactId, purpose: "acceptance" });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Отговорът не беше записан. Опитайте отново." };
  }
  const requestHeaders = await headers();
  try {
    await getDatabase().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`acceptance:${data.offerId}`}))`);
      const [latest] = await tx.select({ kind: offerAcceptances.kind }).from(offerAcceptances)
        .where(and(eq(offerAcceptances.offerId, data.offerId), eq(offerAcceptances.projectId, session.projectId)))
        .orderBy(desc(offerAcceptances.createdAt)).limit(1);
      if (latest?.kind !== "requested") throw new Error("Фирмата още не е поискала приемане или вече сте отговорили.");
      if (data.answer === "accepted") await consumeOtp(tx, data.otpId!);
      const [offer] = await tx.select({ title: changeOrderRevisions.title }).from(changeOrders)
        .innerJoin(changeOrderRevisions, eq(changeOrderRevisions.id, changeOrders.approvedRevisionId))
        .where(eq(changeOrders.id, data.offerId)).limit(1);
      await tx.insert(offerAcceptances).values({
        organizationId: session.organizationId, projectId: session.projectId, offerId: data.offerId, kind: data.answer,
        note: data.note || null, typedName: data.answer === "accepted" ? data.typedName! : null,
        actorType: "portal_contact", actorId: session.contactId, ip: clientIp(requestHeaders), userAgent: requestHeaders.get("user-agent"),
      });
      await tx.insert(timelineEvents).values({
        organizationId: session.organizationId, projectId: session.projectId, changeOrderId: data.offerId, actorType: "portal_contact", actorId: session.contactId,
        eventType: data.answer === "accepted" ? "acceptance_accepted" : "acceptance_issues", visibility: "client",
        metadata: { typedName: data.typedName || null, note: data.note || null },
      });
      await notifyProjectStaff(tx, {
        organizationId: session.organizationId, projectId: session.projectId, eventType: data.answer === "accepted" ? "acceptance_accepted" : "acceptance_issues",
        title: data.answer === "accepted" ? `Клиентът прие работата по „${offer?.title ?? ""}“` : `Клиентът има забележки по „${offer?.title ?? ""}“`,
        body: data.note || null, href: `/app/projects/${session.projectId}?tab=work`,
      });
    });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Отговорът не беше записан. Опитайте отново." };
  }
  revalidatePath(`/portal/${data.projectPublicId}`, "layout");
  revalidatePath(`/app/projects/${session.projectId}`);
  return {};
}

/** A stage of this project the company asked the client to accept. */
async function handoverStage(projectId: string, milestoneId: string) {
  const [stage] = await getDatabase().select({ id: projectMilestones.id, title: projectMilestones.title, offerId: projectMilestones.offerId })
    .from(projectMilestones).where(and(eq(projectMilestones.id, milestoneId), eq(projectMilestones.projectId, projectId))).limit(1);
  if (!stage) throw new Error("Етапът не е намерен.");
  return stage;
}

/** Accepting a stage is signed with a code to the approver's email, like accepting a whole offer. */
export async function requestStageAcceptanceCodeAction(formData: FormData): Promise<{ error?: string; otpId?: string; sentTo?: string }> {
  const parsed = z.object({ projectPublicId: z.uuid(), milestoneId: z.uuid(), typedName: z.string().trim().max(160).optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  if (!data.typedName || data.typedName.length < 2) return { error: "Въведете името си." };
  try {
    const session = await acceptanceSession(data.projectPublicId);
    const stage = await handoverStage(session.projectId, data.milestoneId);
    const otpId = await issueOtp({
      sessionId: session.id,
      contactId: session.contactId,
      purpose: "acceptance",
      email: session.contactEmail!,
      ip: clientIp(await headers()),
      summary: `Приемане на етап „${stage.title}“ от ${data.typedName}.`,
    });
    return { otpId, sentTo: maskEmail(session.contactEmail!) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Кодът не беше изпратен. Опитайте отново." };
  }
}

/** The client's answer to "please accept this stage": accepted (name and emailed code) or remarks to fix. */
export async function answerStageAcceptanceAction(formData: FormData): Promise<{ error?: string }> {
  const parsed = z.object({
    projectPublicId: z.uuid(),
    milestoneId: z.uuid(),
    answer: z.enum(["accepted", "issues"]),
    typedName: z.string().trim().max(160).optional(),
    note: z.string().trim().max(2000).optional(),
    otpId: z.uuid().optional(),
    code: z.string().trim().optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Нещо не е попълнено правилно. Опитайте отново." };
  const data = parsed.data;
  if (data.answer === "accepted" && (!data.typedName || data.typedName.length < 2)) return { error: "Въведете името си." };
  if (data.answer === "accepted" && (!data.otpId || !/^\d{6}$/.test(data.code ?? ""))) return { error: "Въведете 6-цифрения код от имейла." };
  if (data.answer === "issues" && (!data.note || data.note.length < 5)) return { error: "Опишете забележките си." };
  let session: Awaited<ReturnType<typeof acceptanceSession>>;
  let stage: Awaited<ReturnType<typeof handoverStage>>;
  try {
    session = await acceptanceSession(data.projectPublicId);
    stage = await handoverStage(session.projectId, data.milestoneId);
    if (data.answer === "accepted") await checkOtp({ otpId: data.otpId!, code: data.code!, sessionId: session.id, contactId: session.contactId, purpose: "acceptance" });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Отговорът не беше записан. Опитайте отново." };
  }
  const requestHeaders = await headers();
  try {
    await getDatabase().transaction(async (tx) => {
      if (await latestStageHandover(tx, stage.id) !== "requested") throw new Error("Фирмата още не е поискала приемане или вече сте отговорили.");
      if (data.answer === "accepted") await consumeOtp(tx, data.otpId!);
      await tx.insert(stageAcceptances).values({
        organizationId: session.organizationId, projectId: session.projectId, milestoneId: stage.id, kind: data.answer,
        note: data.note || null, typedName: data.answer === "accepted" ? data.typedName! : null,
        actorType: "portal_contact", actorId: session.contactId, ip: clientIp(requestHeaders), userAgent: requestHeaders.get("user-agent"),
      });
      if (data.answer === "accepted") await makeStagePaymentsDue(tx, stage.id);
      await tx.insert(timelineEvents).values({
        organizationId: session.organizationId, projectId: session.projectId, changeOrderId: stage.offerId, actorType: "portal_contact", actorId: session.contactId,
        eventType: data.answer === "accepted" ? "stage_acceptance_accepted" : "stage_acceptance_issues", visibility: "client",
        metadata: { title: stage.title, typedName: data.typedName || null, note: data.note || null },
      });
      // Same notice types as a whole offer's handover, so the team's email settings apply.
      await notifyProjectStaff(tx, {
        organizationId: session.organizationId, projectId: session.projectId, eventType: data.answer === "accepted" ? "acceptance_accepted" : "acceptance_issues",
        title: data.answer === "accepted" ? `Клиентът прие етап „${stage.title}“` : `Клиентът има забележки по етап „${stage.title}“`,
        body: data.note || null, href: `/app/projects/${session.projectId}?tab=work`,
      });
    });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Отговорът не беше записан. Опитайте отново." };
  }
  revalidatePath(`/portal/${data.projectPublicId}`, "layout");
  revalidatePath(`/app/projects/${session.projectId}`);
  return {};
}
