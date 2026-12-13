import "server-only";

import { and, eq, or } from "drizzle-orm";

import { getDatabase } from "@/db";
import { caseLinks, type CaseLinkKind } from "@/db/schema";
import type { CaseLinkRole } from "@/modules/cases/labels";

/** Stored with the later case (the appeal) first, whichever side the lawyer linked from. */
function stored(role: CaseLinkRole, current: string, other: string) {
  const later: Record<CaseLinkRole, [boolean, CaseLinkKind]> = {
    lower: [true, "higher_instance"],
    higher: [false, "higher_instance"],
    main: [true, "private_appeal"],
    private_appeal: [false, "private_appeal"],
    other: [true, "other"],
  };
  const [currentIsLater, kind] = later[role];
  return currentIsLater
    ? { projectId: current, relatedProjectId: other, kind }
    : { projectId: other, relatedProjectId: current, kind };
}

/** Links two of the firm's cases, also used on the new-case form (`linkCase` there). */
export async function insertCaseLink(input: {
  organizationId: string;
  userId: string;
  projectId: string;
  otherProjectId: string;
  role: CaseLinkRole;
  appealedAct: string | null;
}) {
  if (input.projectId === input.otherProjectId)
    throw new Error("Избери друго дело.");
  const db = getDatabase();
  const [existing] = await db
    .select({ id: caseLinks.id })
    .from(caseLinks)
    .where(
      and(
        eq(caseLinks.organizationId, input.organizationId),
        or(
          and(
            eq(caseLinks.projectId, input.projectId),
            eq(caseLinks.relatedProjectId, input.otherProjectId),
          ),
          and(
            eq(caseLinks.projectId, input.otherProjectId),
            eq(caseLinks.relatedProjectId, input.projectId),
          ),
        ),
      ),
    )
    .limit(1);
  if (existing) throw new Error("Двете дела вече са свързани.");
  await db.insert(caseLinks).values({
    organizationId: input.organizationId,
    createdBy: input.userId,
    appealedAct: input.appealedAct,
    ...stored(input.role, input.projectId, input.otherProjectId),
  });
}
