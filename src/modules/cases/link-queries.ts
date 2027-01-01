import "server-only";

import { and, desc, eq, exists, inArray, isNull, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  caseLinks,
  caseProceedings,
  projectMembers,
  projects,
  type ProceedingInstance,
  type ProceedingStatus,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import type { CaseLinkRole } from "@/modules/cases/labels";

/** Only the cases the caller may open: a link to a case they cannot see is left out. */
function visible(context: TenantContext) {
  return seesAllProjects(context)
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
      );
}

/** The newest proceeding of each case: its number, court and status stand for the case in the lists. */
async function latestProceedings(organizationId: string, projectIds: string[]) {
  if (!projectIds.length)
    return new Map<
      string,
      {
        instance: ProceedingInstance;
        court: string | null;
        caseNumber: string | null;
        status: ProceedingStatus;
        reservedOn: string | null;
      }
    >();
  const rows = await getDatabase()
    .selectDistinctOn([caseProceedings.projectId], {
      projectId: caseProceedings.projectId,
      instance: caseProceedings.instance,
      court: caseProceedings.court,
      caseNumber: caseProceedings.caseNumber,
      status: caseProceedings.status,
      reservedOn: caseProceedings.reservedOn,
    })
    .from(caseProceedings)
    .where(
      and(
        inArray(caseProceedings.projectId, projectIds),
        eq(caseProceedings.organizationId, organizationId),
      ),
    )
    .orderBy(caseProceedings.projectId, desc(caseProceedings.position));
  return new Map(rows.map(({ projectId, ...row }) => [projectId, row]));
}

export async function getCaseLinks(context: TenantContext, projectId: string) {
  const db = getDatabase();
  const rows = await db
    .select({
      id: caseLinks.id,
      kind: caseLinks.kind,
      appealedAct: caseLinks.appealedAct,
      forward: sql<boolean>`${caseLinks.projectId} = ${projectId}`,
      otherId: projects.id,
      otherName: projects.name,
    })
    .from(caseLinks)
    .innerJoin(
      projects,
      and(
        eq(projects.organizationId, context.organizationId),
        sql`${projects.id} = case when ${caseLinks.projectId} = ${projectId} then ${caseLinks.relatedProjectId} else ${caseLinks.projectId} end`,
      ),
    )
    .where(
      and(
        eq(caseLinks.organizationId, context.organizationId),
        or(
          eq(caseLinks.projectId, projectId),
          eq(caseLinks.relatedProjectId, projectId),
        ),
        visible(context),
      ),
    )
    .orderBy(caseLinks.createdAt);
  const latest = await latestProceedings(
    context.organizationId,
    rows.map((row) => row.otherId),
  );
  return rows.map((row) => {
    // `forward`: this case is the later one, so the other is what it appeals.
    const role: CaseLinkRole =
      row.kind === "higher_instance"
        ? row.forward
          ? "lower"
          : "higher"
        : row.kind === "private_appeal"
          ? row.forward
            ? "main"
            : "private_appeal"
          : "other";
    return {
      id: row.id,
      role,
      appealedAct: row.appealedAct,
      projectId: row.otherId,
      name: row.otherName,
      proceeding: latest.get(row.otherId) ?? null,
    };
  });
}

export type CaseLinkView = Awaited<ReturnType<typeof getCaseLinks>>[number];

/** The firm's cases to pick from when linking (newest first), labelled with the latest case number. */
export async function listLinkableCases(context: TenantContext) {
  const rows = await getDatabase()
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.organizationId, context.organizationId),
        isNull(projects.archivedAt),
        visible(context),
      ),
    )
    .orderBy(desc(projects.updatedAt))
    .limit(500);
  const latest = await latestProceedings(
    context.organizationId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => {
    const proceeding = latest.get(row.id);
    return {
      value: row.id,
      label: [row.name, proceeding?.caseNumber, proceeding?.court]
        .filter(Boolean)
        .join(" · "),
    };
  });
}
