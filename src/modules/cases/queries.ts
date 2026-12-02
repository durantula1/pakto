import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { getDatabase } from "@/db";
import { caseDetails, caseProceedings } from "@/db/schema";

export async function getCaseFile(organizationId: string, projectId: string) {
  const db = getDatabase();
  const [details, proceedings] = await Promise.all([
    db.select({ caseKind: caseDetails.caseKind }).from(caseDetails).where(and(eq(caseDetails.projectId, projectId), eq(caseDetails.organizationId, organizationId))).limit(1),
    db.select({ id: caseProceedings.id, position: caseProceedings.position, instance: caseProceedings.instance, court: caseProceedings.court, caseNumber: caseProceedings.caseNumber, panel: caseProceedings.panel, status: caseProceedings.status, createdAt: caseProceedings.createdAt })
      .from(caseProceedings)
      .where(and(eq(caseProceedings.projectId, projectId), eq(caseProceedings.organizationId, organizationId)))
      .orderBy(asc(caseProceedings.position)),
  ]);
  return { caseKind: details[0]?.caseKind ?? "civil", proceedings };
}

export type CaseFile = Awaited<ReturnType<typeof getCaseFile>>;
