import "server-only";

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  caseDetails,
  caseProceedings,
  epepActs,
  epepCourts,
  projectDocuments,
} from "@/db/schema";
import { isOutsideCourt } from "@/modules/cases/labels";

/** Whether the client should read "казус" instead of "дело" (see `isOutsideCourt`). */
export async function isMatterOutsideCourt(projectId: string) {
  const db = getDatabase();
  const [[details], proceedings] = await Promise.all([
    db
      .select({ caseKind: caseDetails.caseKind })
      .from(caseDetails)
      .where(eq(caseDetails.projectId, projectId))
      .limit(1),
    db
      .select({
        instance: caseProceedings.instance,
        courtId: caseProceedings.epepCourtId,
        filing: caseProceedings.epepFilingNumber,
      })
      .from(caseProceedings)
      .where(eq(caseProceedings.projectId, projectId)),
  ]);
  return isOutsideCourt(
    details?.caseKind ?? "civil",
    proceedings.map((item) => ({
      instance: item.instance,
      linked: item.courtId != null || item.filing != null,
    })),
  );
}

export async function getCaseFile(organizationId: string, projectId: string) {
  const db = getDatabase();
  const [details, proceedings] = await Promise.all([
    db
      .select({
        caseKind: caseDetails.caseKind,
        customKind: caseDetails.customKind,
        shareHearings: caseDetails.shareHearings,
        costsListedAt: caseDetails.costsListedAt,
      })
      .from(caseDetails)
      .where(
        and(
          eq(caseDetails.projectId, projectId),
          eq(caseDetails.organizationId, organizationId),
        ),
      )
      .limit(1),
    db
      .select({
        id: caseProceedings.id,
        position: caseProceedings.position,
        instance: caseProceedings.instance,
        court: caseProceedings.court,
        caseNumber: caseProceedings.caseNumber,
        panel: caseProceedings.panel,
        status: caseProceedings.status,
        reservedOn: caseProceedings.reservedOn,
        createdAt: caseProceedings.createdAt,
        epepLinked: caseProceedings.epepCourtId,
        epepJudge: caseProceedings.epepJudge,
        epepGid: caseProceedings.epepGid,
        epepSyncedAt: caseProceedings.epepSyncedAt,
        epepSyncError: caseProceedings.epepSyncError,
        epepFailCount: caseProceedings.epepFailCount,
        filingNumber: caseProceedings.epepFilingNumber,
        filingYear: caseProceedings.epepFilingYear,
        filingCheckedAt: caseProceedings.epepFilingCheckedAt,
        filingNote: caseProceedings.epepFilingNote,
        filingCourt: epepCourts.name,
      })
      .from(caseProceedings)
      .leftJoin(
        epepCourts,
        eq(epepCourts.id, caseProceedings.epepFilingCourtId),
      )
      .where(
        and(
          eq(caseProceedings.projectId, projectId),
          eq(caseProceedings.organizationId, organizationId),
        ),
      )
      .orderBy(asc(caseProceedings.position)),
  ]);
  const linked = proceedings
    .filter((item) => item.epepLinked != null)
    .map((item) => item.id);
  const acts = linked.length
    ? await db
        .select({
          proceedingId: epepActs.proceedingId,
          id: epepActs.id,
          kind: epepActs.kind,
          number: epepActs.number,
          signedOn: epepActs.signedOn,
          inPowerOn: epepActs.inPowerOn,
          serviceState: epepActs.serviceState,
          deadlineOn: calendarEvents.startsAt,
          fileState: epepActs.fileState,
          documentId: projectDocuments.id,
        })
        .from(epepActs)
        .leftJoin(
          calendarEvents,
          eq(calendarEvents.id, epepActs.deadlineEventId),
        )
        .leftJoin(
          projectDocuments,
          and(
            eq(projectDocuments.id, epepActs.documentId),
            isNull(projectDocuments.deletedAt),
          ),
        )
        .where(
          and(
            inArray(epepActs.proceedingId, linked),
            eq(epepActs.organizationId, organizationId),
          ),
        )
        .orderBy(desc(epepActs.signedOn))
    : [];
  const caseKind = details[0]?.caseKind ?? "civil";
  return {
    caseKind,
    outsideCourt: isOutsideCourt(
      caseKind,
      proceedings.map((item) => ({
        instance: item.instance,
        linked: item.epepLinked != null || item.filingNumber != null,
      })),
    ),
    customKind: details[0]?.customKind ?? null,
    shareHearings: details[0]?.shareHearings ?? false,
    costsListedAt: details[0]?.costsListedAt ?? null,
    proceedings: proceedings.map(({ epepLinked, ...item }) => ({
      ...item,
      epepLinked: epepLinked != null,
      acts: acts.filter((act) => act.proceedingId === item.id),
    })),
  };
}

export type CaseFile = Awaited<ReturnType<typeof getCaseFile>>;
