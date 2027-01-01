import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarReminders,
  caseDetails,
  caseProceedings,
  clients,
  documentRequests,
  epepActs,
  projectDocuments,
  projectMembers,
  projects,
} from "@/db/schema";
import type { NewAct } from "@/components/cases/new-acts";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { notOthersPersonal } from "@/modules/calendar/queries";
import { suggestDeadline } from "@/modules/epep/acts";

const MAX_EPEP_FAILURES = 6;

export type AttentionItem = {
  id: string;
  title: string;
  detail: string | null;
  href: string;
};

export type CaseAttention = {
  /** Acts from ЕПЕП not answered yet: "Връчено ли ти е?". Empty with the calendar off (nowhere to put the deadline). */
  newActs: NewAct[];
  /** ЕПЕП reading of a pending case that fails or stopped after six failures. */
  epepProblems: AttentionItem[];
  /** The client sent a requested document; the lawyer has not looked at it yet. */
  toReview: AttentionItem[];
  /** Requested documents the client has not sent; overdue ones first. */
  waitingClient: (AttentionItem & {
    projectId: string;
    dueOn: string | null;
    late: boolean;
    remindedAt: Date | null;
  })[];
  /** Filed claims whose case is not formed yet. */
  filings: AttentionItem[];
  /** Cases the court left for decision, the longest waiting first. */
  awaitingDecision: (AttentionItem & {
    days: number;
    /** The last successful reading of ЕПЕП; null = not followed there. */
    checkedAt: Date | null;
  })[];
  /** Reminders of the last 7 days that could not be sent. */
  failedReminders: AttentionItem[];
};

/**
 * What a law firm must not miss on its first screen, besides overdue deadlines: problems with the
 * court data, documents to check, and what the client still owes. Only the cases the member can see.
 */
export async function getCaseAttention(
  context: TenantContext,
  today: string,
): Promise<CaseAttention> {
  const db = getDatabase();
  const visible = (projectId: typeof projects.id) =>
    and(
      eq(projects.organizationId, context.organizationId),
      isNull(projects.archivedAt),
      seesAllProjects(context)
        ? undefined
        : exists(
            db
              .select({ id: projectMembers.projectId })
              .from(projectMembers)
              .where(
                and(
                  eq(projectMembers.projectId, projectId),
                  eq(projectMembers.userId, context.userId),
                ),
              ),
          ),
    );
  const proceedingLabel = sql<string>`concat_ws(' · ', ${caseProceedings.caseNumber}, ${caseProceedings.court})`;
  const [epep, requests, filings, reminders, acts, reserved] =
    await Promise.all([
      db
        .select({
          id: caseProceedings.id,
          projectId: projects.id,
          projectName: projects.name,
          label: proceedingLabel,
          error: caseProceedings.epepSyncError,
          failures: caseProceedings.epepFailCount,
        })
        .from(caseProceedings)
        .innerJoin(projects, eq(projects.id, caseProceedings.projectId))
        .where(
          and(
            visible(projects.id),
            eq(projects.status, "active"),
            isNotNull(caseProceedings.epepCourtId),
            inArray(caseProceedings.status, ["pending", "suspended"]),
            isNotNull(caseProceedings.epepSyncError),
          ),
        )
        .orderBy(desc(caseProceedings.epepFailCount))
        .limit(20),
      db
        .select({
          id: documentRequests.id,
          projectId: projects.id,
          projectName: projects.name,
          title: documentRequests.title,
          status: documentRequests.status,
          dueOn: documentRequests.dueOn,
          remindedAt: documentRequests.remindedAt,
        })
        .from(documentRequests)
        .innerJoin(projects, eq(projects.id, documentRequests.projectId))
        .where(
          and(
            visible(projects.id),
            inArray(documentRequests.status, ["open", "received"]),
          ),
        )
        .orderBy(asc(documentRequests.dueOn), asc(documentRequests.createdAt))
        .limit(100),
      db
        .select({
          id: caseProceedings.id,
          projectId: projects.id,
          projectName: projects.name,
          number: caseProceedings.epepFilingNumber,
          year: caseProceedings.epepFilingYear,
          note: caseProceedings.epepFilingNote,
        })
        .from(caseProceedings)
        .innerJoin(projects, eq(projects.id, caseProceedings.projectId))
        .where(
          and(
            visible(projects.id),
            isNotNull(caseProceedings.epepFilingNumber),
            isNull(caseProceedings.epepCourtId),
          ),
        )
        .orderBy(asc(caseProceedings.epepFilingSince))
        .limit(20),
      db
        .select({
          id: calendarReminders.id,
          eventId: calendarEvents.id,
          title: calendarEvents.title,
          startsAt: calendarEvents.startsAt,
          projectName: projects.name,
        })
        .from(calendarReminders)
        .innerJoin(
          calendarEvents,
          eq(calendarEvents.id, calendarReminders.eventId),
        )
        .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
        .where(
          and(
            eq(calendarReminders.organizationId, context.organizationId),
            eq(calendarReminders.outcome, "failed"),
            gte(calendarReminders.sendAt, sql`now() - interval '7 days'`),
            or(isNull(calendarEvents.projectId), visible(projects.id)),
            notOthersPersonal(context.userId),
          ),
        )
        .limit(10),
      context.features.calendar
        ? db
            .select({
              id: epepActs.id,
              kind: epepActs.kind,
              number: epepActs.number,
              signedOn: epepActs.signedOn,
              documentId: projectDocuments.id,
              projectId: projects.id,
              projectName: projects.name,
              court: caseProceedings.court,
              instance: caseProceedings.instance,
              caseKind: caseDetails.caseKind,
            })
            .from(epepActs)
            .innerJoin(
              caseProceedings,
              eq(caseProceedings.id, epepActs.proceedingId),
            )
            .innerJoin(projects, eq(projects.id, caseProceedings.projectId))
            .leftJoin(clients, eq(clients.id, projects.clientId))
            .leftJoin(caseDetails, eq(caseDetails.projectId, projects.id))
            .leftJoin(
              projectDocuments,
              and(
                eq(projectDocuments.id, epepActs.documentId),
                isNull(projectDocuments.deletedAt),
              ),
            )
            .where(
              and(
                visible(projects.id),
                eq(projects.status, "active"),
                eq(epepActs.serviceState, "waiting"),
                or(
                  isNull(epepActs.askAgainOn),
                  sql`${epepActs.askAgainOn} <= ${today}`,
                ),
              ),
            )
            .orderBy(desc(epepActs.signedOn))
            .limit(50)
        : Promise.resolve([]),
      db
        .select({
          id: caseProceedings.id,
          projectId: projects.id,
          projectName: projects.name,
          label: proceedingLabel,
          reservedOn: sql<string>`${caseProceedings.reservedOn}::text`,
          courtId: caseProceedings.epepCourtId,
          syncedAt: caseProceedings.epepSyncedAt,
        })
        .from(caseProceedings)
        .innerJoin(projects, eq(projects.id, caseProceedings.projectId))
        .where(
          and(
            visible(projects.id),
            eq(projects.status, "active"),
            eq(caseProceedings.status, "pending"),
            isNotNull(caseProceedings.reservedOn),
          ),
        )
        .orderBy(asc(caseProceedings.reservedOn))
        .limit(100),
    ]);
  const caseHref = (projectId: string, tab = "proceedings") =>
    `/app/projects/${projectId}?tab=${tab}`;
  return {
    newActs: acts.map(({ instance, caseKind, ...act }) => ({
      ...act,
      suggested: suggestDeadline(act.kind, caseKind ?? "civil", instance) ?? "",
    })),
    epepProblems: epep.map((row) => ({
      id: row.id,
      title: row.projectName,
      detail: `${row.label ? `${row.label}: ` : ""}${row.failures >= MAX_EPEP_FAILURES ? "автоматичното четене е спряно" : (row.error ?? "")}`,
      href: caseHref(row.projectId),
    })),
    toReview: requests
      .filter((row) => row.status === "received")
      .map((row) => ({
        id: row.id,
        title: row.title,
        detail: row.projectName,
        href: caseHref(row.projectId, "files"),
      })),
    waitingClient: requests
      .filter((row) => row.status === "open")
      .map((row) => ({
        id: row.id,
        title: row.title,
        detail: row.projectName,
        href: caseHref(row.projectId, "files"),
        projectId: row.projectId,
        dueOn: row.dueOn,
        remindedAt: row.remindedAt,
        late: Boolean(row.dueOn && row.dueOn < today),
      }))
      .sort((a, b) => Number(b.late) - Number(a.late)),
    filings: filings.map((row) => ({
      id: row.id,
      title: row.projectName,
      detail: `вх. № ${row.number}/${row.year}${row.note ? ` · ${row.note}` : ""}`,
      href: caseHref(row.projectId),
    })),
    awaitingDecision: reserved.map((row) => ({
      id: row.id,
      title: row.projectName,
      detail: row.label || null,
      href: caseHref(row.projectId),
      days: Math.round(
        (Date.parse(today) - Date.parse(row.reservedOn)) / 86_400_000,
      ),
      checkedAt: row.courtId == null ? null : row.syncedAt,
    })),
    failedReminders: reminders.map((row) => ({
      id: row.id,
      title: row.title,
      detail: row.projectName,
      href: `/app/calendar?event=${row.eventId}`,
    })),
  };
}
