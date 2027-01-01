import "server-only";

import { and, asc, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  clients,
  paymentInstallments,
  projectMembers,
  projectReceipts,
  projects,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { feeStatus } from "@/modules/cases/fees";

export type FeeRow = {
  id: string;
  projectId: string;
  projectName: string;
  clientId: string | null;
  clientName: string | null;
  title: string;
  amountMinor: number;
  receivedMinor: number;
  /** The agreed date of payment; null when there is none. */
  dueOn: string | null;
  /** The due date, or the day the fee was added when there is none: what a period filters by. */
  day: string;
  /** The day of the last payment. */
  paidOn: string | null;
  requested: boolean;
  /** When the client was last asked to confirm it. */
  requestedAt: Date | null;
  confirmedAt: Date | null;
  remindedAt: Date | null;
};

/**
 * Every fee of the law firm's cases the caller can see: overdue first, paid last. As in „Клиенти“ and
 * „Кой ти дължи“, an archived case owes nothing and stays out; its payments remain in „Плащания“.
 */
export async function listFees(context: TenantContext): Promise<FeeRow[]> {
  const received = sql<string>`coalesce((select sum(${projectReceipts.amount}) from ${projectReceipts} where ${projectReceipts.installmentId} = ${paymentInstallments.id}), 0)::text`;
  const rows = await getDatabase()
    .select({
      id: paymentInstallments.id,
      projectId: paymentInstallments.projectId,
      projectName: projects.name,
      clientId: projects.clientId,
      clientName: clients.name,
      title: paymentInstallments.title,
      amount: paymentInstallments.amount,
      received,
      day: paymentInstallments.dueOn,
      hasDueDate: paymentInstallments.hasDueDate,
      paidOn: sql<
        string | null
      >`(select max(${projectReceipts.receivedOn}) from ${projectReceipts} where ${projectReceipts.installmentId} = ${paymentInstallments.id} and ${projectReceipts.amount} > 0 and not exists (select 1 from app.project_receipts c where c.correction_of_id = ${projectReceipts.id}))::text`,
      requestedAt: paymentInstallments.confirmationRequestedAt,
      confirmedAt: paymentInstallments.clientConfirmedAt,
      remindedAt: paymentInstallments.clientRemindedAt,
    })
    .from(paymentInstallments)
    .innerJoin(
      projects,
      and(
        eq(projects.id, paymentInstallments.projectId),
        eq(projects.organizationId, context.organizationId),
      ),
    )
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .where(
      and(
        isNull(projects.archivedAt),
        eq(paymentInstallments.organizationId, context.organizationId),
        isNull(paymentInstallments.offerId),
        seesAllProjects(context)
          ? undefined
          : sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${paymentInstallments.projectId} and pm.user_id = ${context.userId})`,
      ),
    )
    .orderBy(desc(paymentInstallments.dueOn), asc(paymentInstallments.id));
  const today = sofiaTodayIso();
  const fees = rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    clientId: row.clientId,
    clientName: row.clientName,
    title: row.title,
    amountMinor: Math.round(Number(row.amount) * 100),
    receivedMinor: Math.round(Number(row.received) * 100),
    dueOn: row.hasDueDate ? row.day : null,
    day: row.day,
    paidOn: Number(row.received) > 0 ? row.paidOn : null,
    requested: Boolean(row.requestedAt),
    requestedAt: row.requestedAt,
    confirmedAt: row.confirmedAt,
    remindedAt: row.remindedAt,
  }));
  // Overdue first (the oldest on top), then by the nearest due date, then those without one, paid last.
  const rank = (fee: FeeRow) => {
    const status = feeStatus(fee, today);
    return status === "late" ? 0 : status === "paid" ? 3 : fee.dueOn ? 1 : 2;
  };
  return fees.sort(
    (left, right) =>
      rank(left) - rank(right) ||
      (rank(left) < 2 ? left.day.localeCompare(right.day) : 0),
  );
}

export type FeePayment = {
  id: string;
  installmentId: string;
  amountMinor: number;
  receivedOn: string;
};

/** The payments of a case's fees that still count and can be cancelled. The caller has checked the access. */
export async function listFeePayments(
  organizationId: string,
  projectId: string,
): Promise<FeePayment[]> {
  const rows = await getDatabase()
    .select({
      id: projectReceipts.id,
      installmentId: projectReceipts.installmentId,
      amount: projectReceipts.amount,
      receivedOn: projectReceipts.receivedOn,
    })
    .from(projectReceipts)
    .where(
      and(
        eq(projectReceipts.organizationId, organizationId),
        eq(projectReceipts.projectId, projectId),
        isNotNull(projectReceipts.installmentId),
        isNull(projectReceipts.correctionOfId),
        gt(projectReceipts.amount, "0"),
        sql`not exists (select 1 from app.project_receipts c where c.correction_of_id = "project_receipts"."id")`,
      ),
    )
    .orderBy(asc(projectReceipts.receivedOn), asc(projectReceipts.createdAt));
  return rows.flatMap(({ installmentId, amount, ...row }) =>
    installmentId
      ? [
          {
            ...row,
            installmentId,
            amountMinor: Math.round(Number(amount) * 100),
          },
        ]
      : [],
  );
}
