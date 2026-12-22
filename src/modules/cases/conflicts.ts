import "server-only";

import { and, eq, ilike, ne, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import { caseParties, clients, projectMembers, projects } from "@/db/schema";
import type { CasePartyRole } from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";

export type Conflict = {
  key: string;
  name: string;
  /** What this person or company already is for the firm. */
  role: "client" | CasePartyRole;
  /** The case, when the caller may open it. */
  project: { id: string; name: string } | null;
  /** There is a case, but the caller has no access to it. */
  hidden: boolean;
  sameEik: boolean;
};

const legalForms = new Set([
  "еоод",
  "оод",
  "еад",
  "ад",
  "ет",
  "сд",
  "кд",
  "кда",
  "дзд",
  "дззд",
]);

/** The words of a name without case, punctuation and the company's legal form. */
export function nameWords(name: string) {
  return [
    ...new Set(
      name
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length > 1 && !legalForms.has(word)),
    ),
  ];
}

/**
 * The same name, written in full or short: "Иван Петров" is "Иван Георгиев Петров", "Алфа" ООД is "АЛФА".
 * One word matches only one word, so "Алфа" is not "Алфа Банк".
 */
export function sameName(left: string[], right: string[]) {
  const [short, long] =
    left.length <= right.length ? [left, right] : [right, left];
  if (!short.length) return false;
  if (short.length === 1) return long.length === 1 && short[0] === long[0];
  return short.every((word) => long.includes(word));
}

const CANDIDATES = 1000;

/**
 * Is this future client already on the other side of a case, or this party already a client? By ЕИК or by
 * name, across every case of the firm, closed and archived ones included. It is a hint: two people can
 * share a name, so the lawyer decides.
 */
export async function findConflicts(
  context: TenantContext,
  input: {
    as: "client" | "party";
    name: string;
    eik: string | null;
    projectId?: string;
  },
): Promise<Conflict[]> {
  const words = nameWords(input.name);
  if (!words.length && !input.eik) return [];
  const db = getDatabase();
  const like = (column: typeof clients.name | typeof caseParties.name) =>
    words.map((word) => ilike(column, `%${word}%`));
  const assigned = seesAllProjects(context)
    ? sql<boolean>`true`
    : sql<boolean>`exists (select 1 from ${projectMembers} pm where pm.project_id = ${projects.id} and pm.user_id = ${context.userId})`;
  const rows =
    input.as === "client"
      ? await db
          .select({
            id: caseParties.id,
            name: caseParties.name,
            eik: caseParties.eik,
            role: caseParties.role,
            projectId: projects.id,
            projectName: projects.name,
            assigned,
          })
          .from(caseParties)
          .innerJoin(projects, eq(projects.id, caseParties.projectId))
          .where(
            and(
              eq(caseParties.organizationId, context.organizationId),
              or(
                input.eik ? eq(caseParties.eik, input.eik) : undefined,
                ...like(caseParties.name),
              ),
            ),
          )
          .limit(CANDIDATES)
      : await db
          .select({
            id: clients.id,
            name: clients.name,
            eik: clients.eik,
            role: sql<"client">`'client'`,
            projectId: projects.id,
            projectName: projects.name,
            assigned,
          })
          .from(clients)
          .leftJoin(
            projects,
            and(
              eq(projects.clientId, clients.id),
              input.projectId ? ne(projects.id, input.projectId) : undefined,
            ),
          )
          .where(
            and(
              eq(clients.organizationId, context.organizationId),
              or(
                input.eik ? eq(clients.eik, input.eik) : undefined,
                ...like(clients.name),
              ),
            ),
          )
          .limit(CANDIDATES);
  return rows
    .flatMap((row): Conflict[] => {
      const sameEik = Boolean(input.eik && row.eik === input.eik);
      // Two different ЕИК are two companies, whatever they are called.
      if (!sameEik && input.eik && row.eik) return [];
      if (!sameEik && !sameName(words, nameWords(row.name))) return [];
      return [
        {
          key: `${row.id}:${row.projectId ?? ""}`,
          name: row.name,
          role: row.role,
          project:
            row.projectId && row.projectName && row.assigned
              ? { id: row.projectId, name: row.projectName }
              : null,
          hidden: Boolean(row.projectId && !row.assigned),
          sameEik,
        },
      ];
    })
    .slice(0, 5);
}
