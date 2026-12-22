import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  featureRequestEvents,
  featureRequests,
  organizations,
  profiles,
} from "@/db/schema";
import type { TenantContext } from "@/lib/authz/tenant-context";
import {
  activeStatuses,
  featureRequestStatuses,
  type FeatureRequestModule,
  type FeatureRequestStatus,
} from "./labels";

export type FeatureRequestRow = {
  id: string;
  number: number;
  title: string;
  module: FeatureRequestModule;
  status: FeatureRequestStatus;
  dueOn: string | null;
  authorName: string;
  createdAt: string;
  /** A reply or status change the company has not opened yet. */
  news: boolean;
  replied: boolean;
};

const authorName = sql<string>`coalesce(${profiles.displayName}, 'Бивш служител')`;

/** The company's own requests, newest first. */
export async function listOrganizationRequests(
  context: TenantContext,
): Promise<FeatureRequestRow[]> {
  const rows = await getDatabase()
    .select({
      id: featureRequests.id,
      number: featureRequests.number,
      title: featureRequests.title,
      module: featureRequests.module,
      status: featureRequests.status,
      dueOn: featureRequests.dueOn,
      authorName,
      createdAt: featureRequests.createdAt,
      news: sql<boolean>`${featureRequests.updatedAt} > ${featureRequests.seenAt}`,
      replied: sql<boolean>`${featureRequests.reply} is not null`,
    })
    .from(featureRequests)
    .leftJoin(profiles, eq(profiles.id, featureRequests.authorUserId))
    .where(eq(featureRequests.organizationId, context.organizationId))
    .orderBy(desc(featureRequests.createdAt));
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Requests with a reply or status change nobody in the company has opened yet: the sidebar badge. */
export async function countRequestNews(context: TenantContext) {
  const [row] = await getDatabase()
    .select({ value: count() })
    .from(featureRequests)
    .where(
      and(
        eq(featureRequests.organizationId, context.organizationId),
        sql`${featureRequests.updatedAt} > ${featureRequests.seenAt}`,
      ),
    );
  return row?.value ?? 0;
}

export async function countOpenRequests(organizationId: string) {
  const [row] = await getDatabase()
    .select({ value: count() })
    .from(featureRequests)
    .where(
      and(
        eq(featureRequests.organizationId, organizationId),
        inArray(featureRequests.status, activeStatuses),
      ),
    );
  return row?.value ?? 0;
}

export type FeatureRequestDetail = FeatureRequestRow & {
  body: string;
  hasImage: boolean;
  reply: string | null;
  repliedAt: string | null;
  releaseWhere: string | null;
  releasedAt: string | null;
  events: { status: FeatureRequestStatus; at: string }[];
};

/** One request of the company, with its status history. Null when it is not the company's. */
export async function getOrganizationRequest(
  context: TenantContext,
  requestId: string,
): Promise<FeatureRequestDetail | null> {
  const db = getDatabase();
  const [row] = await db
    .select({
      id: featureRequests.id,
      number: featureRequests.number,
      title: featureRequests.title,
      body: featureRequests.body,
      module: featureRequests.module,
      status: featureRequests.status,
      dueOn: featureRequests.dueOn,
      authorName,
      createdAt: featureRequests.createdAt,
      news: sql<boolean>`${featureRequests.updatedAt} > ${featureRequests.seenAt}`,
      hasImage: sql<boolean>`${featureRequests.imagePath} is not null`,
      reply: featureRequests.reply,
      repliedAt: featureRequests.repliedAt,
      releaseWhere: featureRequests.releaseWhere,
      releasedAt: featureRequests.releasedAt,
    })
    .from(featureRequests)
    .leftJoin(profiles, eq(profiles.id, featureRequests.authorUserId))
    .where(
      and(
        eq(featureRequests.id, requestId),
        eq(featureRequests.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const events = await db
    .select({
      status: featureRequestEvents.status,
      at: featureRequestEvents.createdAt,
    })
    .from(featureRequestEvents)
    .where(eq(featureRequestEvents.requestId, row.id))
    .orderBy(asc(featureRequestEvents.createdAt));
  return {
    ...row,
    replied: row.reply !== null,
    createdAt: row.createdAt.toISOString(),
    repliedAt: row.repliedAt?.toISOString() ?? null,
    releasedAt: row.releasedAt?.toISOString() ?? null,
    events: events.map((event) => ({
      status: event.status,
      at: event.at.toISOString(),
    })),
  };
}

/** The company's requests released in the last week and not opened yet, for the "Готово е" card on the dashboard. */
export async function recentReleasesForOrganization(context: TenantContext) {
  const rows = await getDatabase()
    .select({
      id: featureRequests.id,
      title: sql<string>`coalesce(${featureRequests.releaseTitle}, ${featureRequests.title})`,
      where: featureRequests.releaseWhere,
    })
    .from(featureRequests)
    .where(
      and(
        eq(featureRequests.organizationId, context.organizationId),
        eq(featureRequests.status, "released"),
        gt(featureRequests.releasedAt, sql`now() - interval '7 days'`),
        // Opening the request (markRequestSeen) dismisses the card.
        sql`${featureRequests.updatedAt} > ${featureRequests.seenAt}`,
      ),
    )
    .orderBy(desc(featureRequests.releasedAt))
    .limit(3);
  return rows;
}

export type ReleaseSlide = {
  id: string;
  title: string;
  where: string | null;
  requested: boolean;
};

/**
 * Features released since the user last closed "what's new" (or since the welcome screens, for a new user),
 * for everyone. `requested` marks the ones the user's company asked for.
 */
export async function unseenReleases(
  context: TenantContext,
): Promise<ReleaseSlide[]> {
  // A new user (no welcome yet) or a user without a baseline gets nothing: NULL never compares true.
  const mine = sql<boolean>`exists (
    select 1 from ${featureRequests} mine
    where mine.organization_id = ${context.organizationId}
      and (mine.id = ${featureRequests.id} or mine.merged_into_id = ${featureRequests.id})
  )`;
  const since = sql`(select coalesce(p.features_seen_at, p.welcome_seen_at) from ${profiles} p where p.id = ${context.userId})`;
  return getDatabase()
    .select({
      id: featureRequests.id,
      title: sql<string>`coalesce(${featureRequests.releaseTitle}, ${featureRequests.title})`,
      where: featureRequests.releaseWhere,
      requested: mine,
    })
    .from(featureRequests)
    .where(
      and(
        eq(featureRequests.status, "released"),
        isNull(featureRequests.mergedIntoId),
        gt(featureRequests.releasedAt, since),
        // A release only for the company that asked is shown to that company alone.
        or(eq(featureRequests.releasePrivate, false), mine),
      ),
    )
    .orderBy(asc(featureRequests.releasedAt))
    .limit(8);
}

// ---------------------------------------------------------------------------------------------
// Platform admin. The one deliberate exception to "every query filters by organizationId":
// callers must pass `requirePlatformAdmin()` first.

export type AdminRequestFilters = {
  status: FeatureRequestStatus | "all";
  module: FeatureRequestModule | "all";
  q: string;
};

export type AdminRequestRow = FeatureRequestRow & {
  organizationName: string;
  companies: number;
  mergedIntoId: string | null;
};

export async function adminListRequests(
  filters: AdminRequestFilters,
): Promise<AdminRequestRow[]> {
  const conditions = [];
  if (filters.status !== "all")
    conditions.push(eq(featureRequests.status, filters.status));
  if (filters.module !== "all")
    conditions.push(eq(featureRequests.module, filters.module));
  if (filters.q) {
    const pattern = `%${filters.q.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
    conditions.push(
      or(
        ilike(featureRequests.title, pattern),
        ilike(featureRequests.body, pattern),
        ilike(organizations.name, pattern),
      ),
    );
  }
  const rows = await getDatabase()
    .select({
      id: featureRequests.id,
      number: featureRequests.number,
      title: featureRequests.title,
      module: featureRequests.module,
      status: featureRequests.status,
      dueOn: featureRequests.dueOn,
      authorName,
      createdAt: featureRequests.createdAt,
      news: sql<boolean>`${featureRequests.status} = 'received'`,
      replied: sql<boolean>`${featureRequests.reply} is not null`,
      organizationName: organizations.name,
      mergedIntoId: featureRequests.mergedIntoId,
      companies: sql<number>`(
        select count(distinct other.organization_id)::int from ${featureRequests} other
        where other.id = ${featureRequests.id} or other.merged_into_id = ${featureRequests.id}
      )`,
    })
    .from(featureRequests)
    .innerJoin(
      organizations,
      eq(organizations.id, featureRequests.organizationId),
    )
    .leftJoin(profiles, eq(profiles.id, featureRequests.authorUserId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(
      sql`case ${featureRequests.status} when 'received' then 0 when 'reviewing' then 1 when 'planned' then 2 when 'in_progress' then 3 else 4 end`,
      desc(featureRequests.createdAt),
    )
    .limit(300);
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function adminStatusCounts() {
  const db = getDatabase();
  const rows = await db
    .select({ status: featureRequests.status, value: count() })
    .from(featureRequests)
    .groupBy(featureRequests.status);
  const counts = Object.fromEntries(
    featureRequestStatuses.map((status) => [status, 0]),
  ) as Record<FeatureRequestStatus, number>;
  for (const row of rows) counts[row.status] = row.value;
  const [due] = await db
    .select({ value: count() })
    .from(featureRequests)
    .where(
      and(
        inArray(featureRequests.status, ["planned", "in_progress"]),
        sql`${featureRequests.dueOn} <= (now() at time zone 'Europe/Sofia')::date + 7`,
      ),
    );
  const [released30] = await db
    .select({ value: count() })
    .from(featureRequests)
    .where(
      and(
        eq(featureRequests.status, "released"),
        gt(featureRequests.releasedAt, sql`now() - interval '30 days'`),
      ),
    );
  return {
    counts,
    dueSoon: due?.value ?? 0,
    released30: released30?.value ?? 0,
  };
}

export type AdminRequestDetail = {
  id: string;
  number: number;
  title: string;
  body: string;
  module: FeatureRequestModule;
  status: FeatureRequestStatus;
  dueOn: string | null;
  reply: string | null;
  internalNote: string | null;
  releaseTitle: string | null;
  releaseWhere: string | null;
  releasePrivate: boolean;
  hasImage: boolean;
  createdAt: string;
  organizationName: string;
  authorName: string;
  authorEmail: string | null;
  mergedInto: { id: string; number: number; title: string } | null;
  merged: {
    id: string;
    number: number;
    title: string;
    organizationName: string;
  }[];
  /** Other open primary requests this one can be merged into. */
  mergeTargets: {
    id: string;
    number: number;
    title: string;
    organizationName: string;
  }[];
};

export async function adminGetRequest(
  requestId: string,
): Promise<AdminRequestDetail | null> {
  const db = getDatabase();
  const [row] = await db
    .select({
      id: featureRequests.id,
      number: featureRequests.number,
      title: featureRequests.title,
      body: featureRequests.body,
      module: featureRequests.module,
      status: featureRequests.status,
      dueOn: featureRequests.dueOn,
      reply: featureRequests.reply,
      internalNote: featureRequests.internalNote,
      releaseTitle: featureRequests.releaseTitle,
      releaseWhere: featureRequests.releaseWhere,
      releasePrivate: featureRequests.releasePrivate,
      hasImage: sql<boolean>`${featureRequests.imagePath} is not null`,
      createdAt: featureRequests.createdAt,
      organizationName: organizations.name,
      authorName,
      authorEmail: profiles.email,
      mergedIntoId: featureRequests.mergedIntoId,
    })
    .from(featureRequests)
    .innerJoin(
      organizations,
      eq(organizations.id, featureRequests.organizationId),
    )
    .leftJoin(profiles, eq(profiles.id, featureRequests.authorUserId))
    .where(eq(featureRequests.id, requestId))
    .limit(1);
  if (!row) return null;
  const [mergedInto] = row.mergedIntoId
    ? await db
        .select({
          id: featureRequests.id,
          number: featureRequests.number,
          title: featureRequests.title,
        })
        .from(featureRequests)
        .where(eq(featureRequests.id, row.mergedIntoId))
        .limit(1)
    : [];
  const merged = await db
    .select({
      id: featureRequests.id,
      number: featureRequests.number,
      title: featureRequests.title,
      organizationName: organizations.name,
    })
    .from(featureRequests)
    .innerJoin(
      organizations,
      eq(organizations.id, featureRequests.organizationId),
    )
    .where(eq(featureRequests.mergedIntoId, row.id))
    .orderBy(asc(featureRequests.createdAt));
  const mergeTargets =
    row.mergedIntoId || merged.length
      ? []
      : await db
          .select({
            id: featureRequests.id,
            number: featureRequests.number,
            title: featureRequests.title,
            organizationName: organizations.name,
          })
          .from(featureRequests)
          .innerJoin(
            organizations,
            eq(organizations.id, featureRequests.organizationId),
          )
          .where(
            and(
              isNull(featureRequests.mergedIntoId),
              inArray(featureRequests.status, [...activeStatuses]),
              sql`${featureRequests.id} <> ${row.id}`,
            ),
          )
          .orderBy(
            sql`${featureRequests.module} = ${row.module} desc`,
            desc(featureRequests.createdAt),
          )
          .limit(50);
  const { mergedIntoId: _mergedIntoId, ...rest } = row;
  void _mergedIntoId;
  return {
    ...rest,
    createdAt: row.createdAt.toISOString(),
    mergedInto: mergedInto ?? null,
    merged,
    mergeTargets,
  };
}
