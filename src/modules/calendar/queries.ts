import "server-only";

import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarFeeds,
  calendarReminders,
  caseProceedings,
  epepHearings,
  organizationMembers,
  profiles,
  projectMembers,
  projects,
  type CalendarEventKind,
  type CalendarEventStatus,
  type ReminderRecipient,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { sofiaToUtc } from "@/lib/sofia-time";
import { sofiaTodayIso } from "@/lib/sofia-today";

export type CalendarEvent = {
  id: string;
  kind: CalendarEventKind;
  title: string;
  location: string | null;
  notes: string | null;
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
  status: CalendarEventStatus;
  outcomeNote: string | null;
  clientVisible: boolean;
  personal: boolean;
  assigneeUserId: string | null;
  assigneeName: string | null;
  projectId: string | null;
  projectName: string | null;
  proceedingId: string | null;
  proceedingLabel: string | null;
  postponedToId: string | null;
  seriesId: string | null;
  /** The date is read from ЕПЕП and follows the court. */
  fromCourt: boolean;
  reminders: {
    minutes: number;
    recipient: ReminderRecipient;
    sentAt: Date | null;
    outcome: "sent" | "skipped" | "failed" | null;
  }[];
};

/** A personal event is seen only by the person it is for. */
export function notOthersPersonal(userId: string) {
  return or(
    eq(calendarEvents.personal, false),
    eq(calendarEvents.assigneeUserId, userId),
  );
}

/** Events without a case are the team's, unless personal; events of a case follow the case's access. */
export function visibleEventsCondition(
  context: TenantContext,
): SQL | undefined {
  return and(
    notOthersPersonal(context.userId),
    seesAllProjects(context)
      ? undefined
      : or(
          isNull(calendarEvents.projectId),
          sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${calendarEvents.projectId} and pm.user_id = ${context.userId})`,
        ),
  );
}

const eventColumns = {
  id: calendarEvents.id,
  kind: calendarEvents.kind,
  title: calendarEvents.title,
  location: calendarEvents.location,
  notes: calendarEvents.notes,
  startsAt: calendarEvents.startsAt,
  endsAt: calendarEvents.endsAt,
  allDay: calendarEvents.allDay,
  status: calendarEvents.status,
  outcomeNote: calendarEvents.outcomeNote,
  clientVisible: calendarEvents.clientVisible,
  personal: calendarEvents.personal,
  assigneeUserId: calendarEvents.assigneeUserId,
  assigneeName: profiles.displayName,
  projectId: calendarEvents.projectId,
  projectName: projects.name,
  proceedingId: calendarEvents.proceedingId,
  proceedingCourt: caseProceedings.court,
  proceedingNumber: caseProceedings.caseNumber,
  postponedToId: calendarEvents.postponedToId,
  seriesId: calendarEvents.seriesId,
  fromCourt: sql<boolean>`exists (select 1 from ${epepHearings} h where h.calendar_event_id = ${calendarEvents.id})`,
};

async function withReminders(
  rows: (Omit<CalendarEvent, "reminders" | "proceedingLabel"> & {
    proceedingCourt: string | null;
    proceedingNumber: string | null;
  })[],
): Promise<CalendarEvent[]> {
  if (!rows.length) return [];
  const reminders = await getDatabase()
    .select({
      eventId: calendarReminders.eventId,
      minutes: calendarReminders.offsetMinutes,
      recipient: calendarReminders.recipient,
      sentAt: calendarReminders.sentAt,
      outcome: calendarReminders.outcome,
    })
    .from(calendarReminders)
    .where(
      inArray(
        calendarReminders.eventId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(calendarReminders.offsetMinutes));
  return rows.map(({ proceedingCourt, proceedingNumber, ...row }) => ({
    ...row,
    proceedingLabel:
      [proceedingNumber, proceedingCourt].filter(Boolean).join(" · ") || null,
    reminders: reminders
      .filter((reminder) => reminder.eventId === row.id)
      .map(({ minutes, recipient, sentAt, outcome }) => ({
        minutes,
        recipient,
        sentAt,
        outcome,
      })),
  }));
}

function eventsQuery() {
  return getDatabase()
    .select(eventColumns)
    .from(calendarEvents)
    .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
    .leftJoin(profiles, eq(profiles.id, calendarEvents.assigneeUserId))
    .leftJoin(
      caseProceedings,
      eq(caseProceedings.id, calendarEvents.proceedingId),
    );
}

/** Events that start in [from, to), oldest first. `mine` keeps the caller's own and the team's. */
export async function listEvents(
  context: TenantContext,
  range: { from: Date; to: Date },
  filters: {
    mine?: boolean;
    kind?: CalendarEventKind | CalendarEventKind[];
    status?: CalendarEventStatus;
    projectId?: string;
  } = {},
) {
  const rows = await eventsQuery()
    .where(
      and(
        eq(calendarEvents.organizationId, context.organizationId),
        gte(calendarEvents.startsAt, range.from),
        lt(calendarEvents.startsAt, range.to),
        visibleEventsCondition(context),
        filters.mine
          ? or(
              eq(calendarEvents.assigneeUserId, context.userId),
              isNull(calendarEvents.assigneeUserId),
            )
          : undefined,
        filters.kind
          ? inArray(calendarEvents.kind, [filters.kind].flat())
          : undefined,
        filters.status ? eq(calendarEvents.status, filters.status) : undefined,
        filters.projectId
          ? eq(calendarEvents.projectId, filters.projectId)
          : undefined,
      ),
    )
    .orderBy(asc(calendarEvents.startsAt))
    .limit(500);
  return withReminders(rows);
}

/** All events of one case, for its "Досие" tab. The caller has checked access to the case. */
export async function listProjectEvents(
  organizationId: string,
  projectId: string,
) {
  const rows = await eventsQuery()
    .where(
      and(
        eq(calendarEvents.organizationId, organizationId),
        eq(calendarEvents.projectId, projectId),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt))
    .limit(300);
  return withReminders(rows);
}

export async function getEvent(context: TenantContext, eventId: string) {
  const rows = await eventsQuery()
    .where(
      and(
        eq(calendarEvents.organizationId, context.organizationId),
        eq(calendarEvents.id, eventId),
        visibleEventsCondition(context),
      ),
    )
    .limit(1);
  return (await withReminders(rows))[0] ?? null;
}

/** Cases (projects) an event can be attached to: open ones the caller sees, newest first. */
export async function listEventProjects(context: TenantContext) {
  const db = getDatabase();
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.organizationId, context.organizationId),
        isNull(projects.archivedAt),
        seesAllProjects(context)
          ? undefined
          : sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${projects.id} and pm.user_id = ${context.userId})`,
      ),
    )
    .orderBy(sql`${projects.updatedAt} desc`)
    .limit(200);
}

export async function listProceedingOptions(organizationId: string) {
  return getDatabase()
    .select({
      id: caseProceedings.id,
      projectId: caseProceedings.projectId,
      court: caseProceedings.court,
      caseNumber: caseProceedings.caseNumber,
      instance: caseProceedings.instance,
    })
    .from(caseProceedings)
    .where(eq(caseProceedings.organizationId, organizationId))
    .orderBy(asc(caseProceedings.projectId), asc(caseProceedings.position));
}

export async function listTeam(organizationId: string) {
  return getDatabase()
    .select({ userId: organizationMembers.userId, name: profiles.displayName })
    .from(organizationMembers)
    .innerJoin(
      profiles,
      and(
        eq(profiles.id, organizationMembers.userId),
        isNull(profiles.deletedAt),
      ),
    )
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .orderBy(asc(profiles.displayName));
}

export async function hasActiveFeed(context: TenantContext) {
  const [row] = await getDatabase()
    .select({ id: calendarFeeds.id, createdAt: calendarFeeds.createdAt })
    .from(calendarFeeds)
    .where(
      and(
        eq(calendarFeeds.organizationId, context.organizationId),
        eq(calendarFeeds.userId, context.userId),
        isNull(calendarFeeds.revokedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** The cases left for decision and since when (the latest one), for the cases list. */
export async function reservedCases(
  organizationId: string,
  projectIds: string[],
) {
  if (!projectIds.length) return new Map<string, string>();
  const rows = await getDatabase()
    .select({
      projectId: caseProceedings.projectId,
      reservedOn: sql<string>`max(${caseProceedings.reservedOn})::text`,
    })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.organizationId, organizationId),
        inArray(caseProceedings.projectId, projectIds),
        eq(caseProceedings.status, "pending"),
        isNotNull(caseProceedings.reservedOn),
      ),
    )
    .groupBy(caseProceedings.projectId);
  return new Map(rows.map((row) => [row.projectId, row.reservedOn]));
}

/** The cases with a suspended proceeding, for the cases list. */
export async function suspendedCases(
  organizationId: string,
  projectIds: string[],
) {
  if (!projectIds.length) return new Set<string>();
  const rows = await getDatabase()
    .selectDistinct({ projectId: caseProceedings.projectId })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.organizationId, organizationId),
        inArray(caseProceedings.projectId, projectIds),
        eq(caseProceedings.status, "suspended"),
      ),
    );
  return new Set(rows.map((row) => row.projectId));
}

/**
 * What a case waits for: everything scheduled from today on, and in an active case also a missed deadline
 * until someone marks it, so it cannot slip off the list.
 */
function awaitsCase() {
  const today = sofiaToUtc(sofiaTodayIso());
  return and(
    eq(calendarEvents.status, "scheduled"),
    or(
      gte(calendarEvents.startsAt, today),
      and(eq(calendarEvents.kind, "deadline"), eq(projects.status, "active")),
    ),
  );
}

/** The moment `nextCaseEvents` shows for a row of `projects`, to order the cases list by. */
export function nextCaseEventAt() {
  return sql`(${getDatabase()
    .select({ at: sql`min(${calendarEvents.startsAt})` })
    .from(calendarEvents)
    .where(and(eq(calendarEvents.projectId, projects.id), awaitsCase()))})`;
}

/** The next hearing, deadline or meeting of each case, for the cases list; a missed deadline comes first. */
export async function nextCaseEvents(
  context: TenantContext,
  projectIds: string[],
) {
  const result = new Map<
    string,
    { startsAt: Date; title: string; overdue: boolean }
  >();
  if (!projectIds.length) return result;
  const today = sofiaToUtc(sofiaTodayIso());
  const rows = await getDatabase()
    .selectDistinctOn([calendarEvents.projectId], {
      projectId: calendarEvents.projectId,
      startsAt: calendarEvents.startsAt,
      title: calendarEvents.title,
    })
    .from(calendarEvents)
    .innerJoin(projects, eq(projects.id, calendarEvents.projectId))
    .where(
      and(
        eq(calendarEvents.organizationId, context.organizationId),
        inArray(calendarEvents.projectId, projectIds),
        awaitsCase(),
      ),
    )
    .orderBy(calendarEvents.projectId, asc(calendarEvents.startsAt));
  for (const row of rows)
    if (row.projectId)
      result.set(row.projectId, {
        startsAt: row.startsAt,
        title: row.title,
        overdue: row.startsAt < today,
      });
  return result;
}
