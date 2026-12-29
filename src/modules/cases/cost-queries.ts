import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import { caseCosts, caseDetails, projectDocuments } from "@/db/schema";
import type { CaseCost } from "@/modules/cases/costs";

/** The costs of a case with the document that proves each one, and when the list was last made. */
export async function getCaseCosts(organizationId: string, projectId: string) {
  const db = getDatabase();
  const [costs, [details]] = await Promise.all([
    db
      .select({
        id: caseCosts.id,
        kind: caseCosts.kind,
        title: caseCosts.title,
        amountCents: caseCosts.amountCents,
        paidOn: caseCosts.paidOn,
        documentId: projectDocuments.id,
        documentName: projectDocuments.name,
        updatedAt: caseCosts.updatedAt,
      })
      .from(caseCosts)
      .leftJoin(
        projectDocuments,
        and(
          eq(projectDocuments.id, caseCosts.documentId),
          eq(projectDocuments.organizationId, caseCosts.organizationId),
          isNull(projectDocuments.deletedAt),
        ),
      )
      .where(
        and(
          eq(caseCosts.organizationId, organizationId),
          eq(caseCosts.projectId, projectId),
        ),
      )
      .orderBy(asc(caseCosts.createdAt)),
    db
      .select({ listedAt: caseDetails.costsListedAt })
      .from(caseDetails)
      .where(
        and(
          eq(caseDetails.organizationId, organizationId),
          eq(caseDetails.projectId, projectId),
        ),
      )
      .limit(1),
  ]);
  const listedAt = details?.listedAt ?? null;
  return {
    costs: costs satisfies CaseCost[],
    listedAt,
    stale: Boolean(listedAt && costs.some((cost) => cost.updatedAt > listedAt)),
  };
}
