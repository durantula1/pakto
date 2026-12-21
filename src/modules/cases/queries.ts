import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  caseDetails,
  caseProceedings,
  epepActs,
  epepCourts,
} from "@/db/schema";

export async function getCaseFile(organizationId: string, projectId: string) {
  const db = getDatabase();
  const [details, proceedings] = await Promise.all([
    db
      .select({
        caseKind: caseDetails.caseKind,
        customKind: caseDetails.customKind,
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
        })
        .from(epepActs)
        .where(
          and(
            inArray(epepActs.proceedingId, linked),
            eq(epepActs.organizationId, organizationId),
          ),
        )
        .orderBy(desc(epepActs.signedOn))
    : [];
  return {
    caseKind: details[0]?.caseKind ?? "civil",
    customKind: details[0]?.customKind ?? null,
    proceedings: proceedings.map(({ epepLinked, ...item }) => ({
      ...item,
      epepLinked: epepLinked != null,
      acts: acts.filter((act) => act.proceedingId === item.id).slice(0, 5),
    })),
  };
}

export type CaseFile = Awaited<ReturnType<typeof getCaseFile>>;
