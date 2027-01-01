import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  paymentInstallments,
  projectMembers,
  projectReceipts,
  projects,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";

export type FeeRow = {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  amountMinor: number;
  receivedMinor: number;
  dueOn: string;
  requested: boolean;
  /** When the client was last asked to confirm it. */
  requestedAt: Date | null;
  confirmedAt: Date | null;
  remindedAt: Date | null;
};

/** Every fee of the law firm's cases the caller can see: unpaid first, then by date. */
export async function listFees(context: TenantContext): Promise<FeeRow[]> {
  const receivedSum = sql`coalesce((select sum(${projectReceipts.amount}) from ${projectReceipts} where ${projectReceipts.installmentId} = ${paymentInstallments.id}), 0)`;
  const received = sql<string>`${receivedSum}::text`;
  const rows = await getDatabase()
    .select({
      id: paymentInstallments.id,
      projectId: paymentInstallments.projectId,
      projectName: projects.name,
      title: paymentInstallments.title,
      amount: paymentInstallments.amount,
      received,
      dueOn: paymentInstallments.dueOn,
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
    .where(
      and(
        eq(paymentInstallments.organizationId, context.organizationId),
        isNull(paymentInstallments.offerId),
        seesAllProjects(context)
          ? undefined
          : sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${paymentInstallments.projectId} and pm.user_id = ${context.userId})`,
      ),
    )
    .orderBy(
      sql`(${paymentInstallments.amount} > ${receivedSum}) desc`,
      desc(paymentInstallments.dueOn),
      asc(projects.name),
    )
    .limit(500);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    title: row.title,
    amountMinor: Math.round(Number(row.amount) * 100),
    receivedMinor: Math.round(Number(row.received) * 100),
    dueOn: row.dueOn,
    requested: Boolean(row.requestedAt),
    requestedAt: row.requestedAt,
    confirmedAt: row.confirmedAt,
    remindedAt: row.remindedAt,
  }));
}
