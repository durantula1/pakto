import "server-only";

import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import { clients, projects } from "@/db/schema";
import { can } from "@/lib/authz/permissions";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import {
  clientFilters,
  visibleProject,
  type ClientFilters,
} from "@/modules/clients/queries";

export type ClientSort = "activity" | "name";

/** Unpaid fees show only to who sees money, and only while the firm uses „Хонорари“. */
export function seesClientFees(context: TenantContext) {
  return (
    context.features.finance &&
    (can(context, "finance.view") || can(context, "payments.record"))
  );
}

/**
 * „Клиенти“ of a law firm: each client with their active cases, unpaid fees and last activity, counted only
 * over the cases the caller may see. As in „Кой ти дължи“, an archived case owes nothing.
 */
export async function listClientRegister(
  context: TenantContext,
  filters: ClientFilters & {
    sort: ClientSort;
    limit: number;
    offset: number;
  },
) {
  const db = getDatabase();
  const cases = db
    .select({
      clientId: projects.clientId,
      total: sql<number>`count(*)::int`.as("total"),
      active:
        sql<number>`(count(*) filter (where "projects"."status" = 'active' and "projects"."archived_at" is null))::int`.as(
          "active",
        ),
      // A hearing, a note, a payment or a client's visit counts, not only a change of the case itself.
      activity: sql<string>`max(greatest(
        "projects"."updated_at",
        (select max(t.created_at) from app.timeline_events t where t.project_id = "projects"."id"),
        (select max(e.updated_at) from app.calendar_events e where e.project_id = "projects"."id"),
        (select max(n.updated_at) from app.internal_notes n where n.project_id = "projects"."id" and n.deleted_at is null),
        (select max(r.created_at) from app.project_receipts r where r.project_id = "projects"."id")
      ))`.as("activity"),
      unpaid: (seesClientFees(context)
        ? sql<string>`sum(case when "projects"."archived_at" is null then (
            select sum(greatest(i.amount - coalesce((select sum(r.amount) from app.project_receipts r where r.installment_id = i.id), 0), 0))
            from app.payment_installments i
            where i.project_id = "projects"."id" and i.offer_id is null
          ) end)`
        : sql<string>`null::numeric`
      ).as("unpaid"),
    })
    .from(projects)
    .where(
      and(
        eq(projects.organizationId, context.organizationId),
        isNotNull(projects.clientId),
        visibleProject(context),
      ),
    )
    .groupBy(projects.clientId)
    .as("cases");
  const activity = sql<string>`coalesce(${cases.activity}, ${clients.createdAt})`;
  const byName = sql`ltrim(${clients.name}, ' "''„“”«»') collate "bg-x-icu"`;
  const rows = await db
    .select({
      id: clients.id,
      name: clients.name,
      kind: clients.kind,
      eik: clients.eik,
      email: clients.email,
      phone: clients.phone,
      archivedAt: clients.archivedAt,
      cases: sql<number>`coalesce(${cases.total}, 0)`,
      activeCases: sql<number>`coalesce(${cases.active}, 0)`,
      unpaid: sql<string>`coalesce(${cases.unpaid}, 0)::text`,
      activity,
    })
    .from(clients)
    .leftJoin(cases, eq(cases.clientId, clients.id))
    .where(
      and(
        clientFilters(context, filters),
        seesAllProjects(context) ? undefined : isNotNull(cases.clientId),
      ),
    )
    .orderBy(
      ...(filters.sort === "name" ? [byName] : [desc(activity)]),
      clients.id,
    )
    .limit(filters.limit)
    .offset(filters.offset);
  return rows.map(({ unpaid, activity: at, ...row }) => ({
    ...row,
    unpaidMinor: Math.round(Number(unpaid) * 100),
    lastActivityAt: new Date(at),
  }));
}
