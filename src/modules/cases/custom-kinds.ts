import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db";
import { caseCustomKinds, type CaseKind } from "@/db/schema";
import { outsideCourtKinds } from "@/modules/cases/labels";

type Executor = Pick<ReturnType<typeof getDatabase>, "insert">;

export const caseKindValues = [
  "civil",
  "commercial",
  "administrative",
  "admin_penal",
  "criminal",
  "enforcement",
  "advice",
  "other",
] as const;

export const customKindField = z.string().trim().max(60).optional();

/** The firm's own kinds, for the select. */
export async function listCustomKinds(organizationId: string) {
  const rows = await getDatabase()
    .select({ name: caseCustomKinds.name })
    .from(caseCustomKinds)
    .where(eq(caseCustomKinds.organizationId, organizationId))
    .orderBy(asc(caseCustomKinds.name));
  return rows.map((row) => row.name);
}

/**
 * "Друго" needs a name of 2 to 60 characters; it is kept in the firm's list. Any other kind has no name.
 * A kind written in other letters-case than an existing one reuses the existing name.
 */
export async function resolveCaseKind(
  executor: Executor,
  organizationId: string,
  caseKind: CaseKind,
  customKind: string | undefined,
): Promise<{ caseKind: CaseKind; customKind: string | null }> {
  if (caseKind !== "other") return { caseKind, customKind: null };
  const name = (customKind ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new Error("Въведи името на вида дело.");
  const offered = outsideCourtKinds.find(
    (item) => item.toLowerCase() === name.toLowerCase(),
  );
  if (offered) return { caseKind, customKind: offered };
  const existing = (await listCustomKinds(organizationId)).find(
    (item) => item.toLowerCase() === name.toLowerCase(),
  );
  if (existing) return { caseKind, customKind: existing };
  await executor
    .insert(caseCustomKinds)
    .values({ organizationId, name })
    .onConflictDoNothing();
  return { caseKind, customKind: name };
}
