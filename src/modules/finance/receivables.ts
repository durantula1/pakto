import "server-only";

import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  changeOrders,
  clients,
  paymentClaims,
  paymentInstallments,
  projectMembers,
  projectReceipts,
  projects,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { cents, getProjectsTotals } from "@/modules/projects/state";

export type Receivable = {
  id: string;
  organizationId: string;
  projectId: string;
  projectName: string;
  projectStatus: string;
  clientName: string | null;
  title: string;
  currency: string;
  dueOn: string;
  /** False for a law firm's fee with no agreed date. */
  hasDueDate: boolean;
  remainingMinor: bigint;
  /** The client says it is paid and the company has not confirmed yet. */
  claimed: boolean;
  remindedAt: Date | null;
  /** A law firm's fee the client has already been shown (asked to confirm, or confirmed). */
  known: boolean;
};

/**
 * Unpaid installments with what is left of each, by due date. The same rule as `getProjectState`: money
 * recorded for an offer without naming an installment covers its unpaid installments in the order they fall
 * due. Archived projects and canceled offers owe nothing.
 */
export async function loadReceivables(
  where: SQL | undefined,
): Promise<Receivable[]> {
  const db = getDatabase();
  const rows = await db
    .select({
      id: paymentInstallments.id,
      organizationId: paymentInstallments.organizationId,
      projectId: paymentInstallments.projectId,
      projectName: projects.name,
      projectStatus: projects.status,
      clientName: clients.name,
      offerId: paymentInstallments.offerId,
      title: paymentInstallments.title,
      amount: paymentInstallments.amount,
      currency: paymentInstallments.currency,
      dueOn: paymentInstallments.dueOn,
      hasDueDate: paymentInstallments.hasDueDate,
      remindedAt: paymentInstallments.clientRemindedAt,
      requestedAt: paymentInstallments.confirmationRequestedAt,
      confirmedAt: paymentInstallments.clientConfirmedAt,
    })
    .from(paymentInstallments)
    .innerJoin(projects, eq(projects.id, paymentInstallments.projectId))
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(changeOrders, eq(changeOrders.id, paymentInstallments.offerId))
    .where(
      and(
        where,
        isNull(projects.archivedAt),
        ne(projects.status, "archived"),
        or(
          isNull(paymentInstallments.offerId),
          and(
            isNotNull(changeOrders.approvedRevisionId),
            ne(changeOrders.lifecycleStatus, "canceled"),
            isNull(changeOrders.archivedAt),
          ),
        ),
      ),
    )
    .orderBy(asc(paymentInstallments.dueOn), asc(paymentInstallments.id));
  if (!rows.length) return [];
  const projectIds = [...new Set(rows.map((row) => row.projectId))];
  const [receipts, claims] = await Promise.all([
    db
      .select({
        projectId: projectReceipts.projectId,
        offerId: projectReceipts.offerId,
        installmentId: projectReceipts.installmentId,
        paid: sql<string>`sum(${projectReceipts.amount})::text`,
      })
      .from(projectReceipts)
      .where(inArray(projectReceipts.projectId, projectIds))
      .groupBy(
        projectReceipts.projectId,
        projectReceipts.offerId,
        projectReceipts.installmentId,
      ),
    db
      .select({
        projectId: paymentClaims.projectId,
        installmentId: paymentClaims.installmentId,
      })
      .from(paymentClaims)
      .where(
        and(
          inArray(paymentClaims.projectId, projectIds),
          eq(paymentClaims.status, "pending"),
        ),
      ),
  ]);
  const planOf = (row: { projectId: string; offerId: string | null }) =>
    `${row.projectId}:${row.offerId ?? ""}`;
  const direct = new Map<string, bigint>();
  const loose = new Map<string, bigint>();
  const own = new Set(rows.map((row) => row.id));
  for (const receipt of receipts) {
    const paid = cents(receipt.paid);
    if (receipt.installmentId && own.has(receipt.installmentId))
      direct.set(
        receipt.installmentId,
        (direct.get(receipt.installmentId) ?? 0n) + paid,
      );
    else loose.set(planOf(receipt), (loose.get(planOf(receipt)) ?? 0n) + paid);
  }
  // An overpaid installment lends its surplus to the next ones of the same plan.
  const open = rows.map((row) => {
    const left = cents(row.amount) - (direct.get(row.id) ?? 0n);
    if (left < 0n)
      loose.set(planOf(row), (loose.get(planOf(row)) ?? 0n) - left);
    return { row, left: left > 0n ? left : 0n };
  });
  const claimed = new Set(
    claims.map((claim) => claim.installmentId ?? claim.projectId),
  );
  return open.flatMap(({ row, left }) => {
    const spare = loose.get(planOf(row)) ?? 0n;
    const covered = spare <= 0n ? 0n : spare < left ? spare : left;
    if (covered) loose.set(planOf(row), spare - covered);
    const remainingMinor = left - covered;
    if (remainingMinor <= 0n) return [];
    return [
      {
        id: row.id,
        organizationId: row.organizationId,
        projectId: row.projectId,
        projectName: row.projectName,
        projectStatus: row.projectStatus,
        clientName: row.clientName,
        title: row.title,
        currency: row.currency,
        dueOn: row.dueOn,
        hasDueDate: row.hasDueDate,
        remainingMinor,
        claimed: claimed.has(row.id) || claimed.has(row.projectId),
        remindedAt: row.remindedAt,
        known: Boolean(row.requestedAt || row.confirmedAt),
      },
    ];
  });
}

const visibleProjects = (context: TenantContext) =>
  and(
    eq(projects.organizationId, context.organizationId),
    seesAllProjects(context)
      ? undefined
      : exists(
          getDatabase()
            .select({ id: projectMembers.projectId })
            .from(projectMembers)
            .where(
              and(
                eq(projectMembers.projectId, projects.id),
                eq(projectMembers.userId, context.userId),
              ),
            ),
        ),
  );

/** "Кой ти дължи": every unpaid installment of the projects the caller sees. */
export function listReceivables(context: TenantContext) {
  return loadReceivables(visibleProjects(context));
}

export type Unplanned = {
  projectId: string;
  projectName: string;
  clientName: string | null;
  currency: string;
  remainingMinor: bigint;
};

/** Agreed money no installment covers: the client owes it, but no date says when. */
export async function listUnplanned(
  context: TenantContext,
  receivables: Receivable[],
): Promise<Unplanned[]> {
  const rows = await getDatabase()
    .select({
      id: projects.id,
      name: projects.name,
      clientName: clients.name,
    })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .where(
      and(
        visibleProjects(context),
        isNull(projects.archivedAt),
        ne(projects.status, "archived"),
      ),
    )
    .orderBy(asc(projects.name));
  const totals = await getProjectsTotals(
    context.organizationId,
    rows.map((row) => row.id),
  );
  const planned = new Map<string, bigint>();
  for (const row of receivables)
    planned.set(
      row.projectId,
      (planned.get(row.projectId) ?? 0n) + row.remainingMinor,
    );
  return rows.flatMap((row) => {
    const total = totals.get(row.id);
    const remainingMinor =
      (total?.remainingMinor ?? 0n) - (planned.get(row.id) ?? 0n);
    return total && remainingMinor > 0n
      ? [
          {
            projectId: row.id,
            projectName: row.name,
            clientName: row.clientName,
            currency: total.currency,
            remainingMinor,
          },
        ]
      : [];
  });
}
