import "server-only";

import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";

import { getDatabase } from "@/db";
import { caseParties, caseProceedings, epepActs, projects } from "@/db/schema";
import { actName } from "@/modules/epep/acts";

/** Shorter words are in every act, so they do not search the texts. */
const MIN_TEXT = 4;

/** "512/2025", "512 / 2025", "гр.д. 512/2025" or "512 2025": the number and year of a case. */
export function caseNumberParts(term: string) {
  const match = term.match(/(\d{1,6})\s*[/ ]\s*((?:19|20)\d{2})\s*$/);
  return match ? { number: Number(match[1]), year: Number(match[2]) } : null;
}

/**
 * A project matches by any of its proceedings (number, court, judge, ЕПЕП number and year) or by
 * a party's name or ЕИК, so a lawyer finds the case by whatever the caller on the phone says.
 */
export function caseSearch(term: string): SQL {
  const like = `%${term}%`;
  const parts = caseNumberParts(term);
  const digits = term.replace(/\s/g, "");
  return sql`(exists (select 1 from ${caseProceedings} cp where cp.project_id = ${projects.id} and (
      cp.case_number ilike ${like} or cp.court ilike ${like} or cp.epep_judge ilike ${like}
      ${parts ? sql`or (cp.epep_reg_number = ${parts.number} and cp.epep_reg_year = ${parts.year}) or regexp_replace(cp.case_number, '\\s', '', 'g') ilike ${`%${parts.number}/${parts.year}%`}` : sql``}
    ))
    or exists (select 1 from ${caseParties} p where p.project_id = ${projects.id} and (
      p.name ilike ${like} ${/^\d{9,13}$/.test(digits) ? sql`or p.eik = ${digits}` : sql``}
    ))
    ${term.length >= MIN_TEXT ? sql`or exists (select 1 from ${epepActs} a join ${caseProceedings} ap on ap.id = a.proceeding_id where ap.project_id = ${projects.id} and a.body_text ilike ${like})` : sql``})`;
}

/** The proceedings and parties of these projects that match, to show why a case was found. */
export async function caseSearchDetail(term: string, projectIds: string[]) {
  if (!projectIds.length) return new Map<string, string>();
  const like = `%${term}%`;
  const parts = caseNumberParts(term);
  const db = getDatabase();
  const [proceedings, parties, acts] = await Promise.all([
    db
      .select({
        projectId: caseProceedings.projectId,
        number: caseProceedings.caseNumber,
        court: caseProceedings.court,
      })
      .from(caseProceedings)
      .where(
        and(
          inArray(caseProceedings.projectId, projectIds),
          or(
            ilike(caseProceedings.caseNumber, like),
            ilike(caseProceedings.court, like),
            parts
              ? and(
                  eq(caseProceedings.epepRegNumber, parts.number),
                  eq(caseProceedings.epepRegYear, parts.year),
                )
              : undefined,
            parts
              ? sql`regexp_replace(${caseProceedings.caseNumber}, '\\s', '', 'g') ilike ${`%${parts.number}/${parts.year}%`}`
              : undefined,
          ),
        ),
      ),
    db
      .select({
        projectId: caseParties.projectId,
        name: caseParties.name,
        eik: caseParties.eik,
      })
      .from(caseParties)
      .where(
        and(
          inArray(caseParties.projectId, projectIds),
          or(
            ilike(caseParties.name, like),
            eq(caseParties.eik, term.replace(/\s/g, "")),
          ),
        ),
      ),
    term.length >= MIN_TEXT
      ? db
          .select({
            projectId: caseProceedings.projectId,
            kind: epepActs.kind,
            number: epepActs.number,
            text: sql<string>`substr(${epepActs.bodyText}, greatest(position(lower(${term}) in lower(${epepActs.bodyText})) - 25, 1), ${term.length + 60}::int)`,
          })
          .from(epepActs)
          .innerJoin(
            caseProceedings,
            eq(caseProceedings.id, epepActs.proceedingId),
          )
          .where(
            and(
              inArray(caseProceedings.projectId, projectIds),
              ilike(epepActs.bodyText, like),
            ),
          )
          .orderBy(desc(epepActs.signedOn))
          .limit(50)
      : Promise.resolve([]),
  ]);
  const found = new Map<string, string>();
  for (const row of proceedings)
    if (!found.has(row.projectId))
      found.set(
        row.projectId,
        [row.number, row.court].filter(Boolean).join(" · "),
      );
  for (const row of parties)
    if (!found.has(row.projectId))
      found.set(row.projectId, [row.name, row.eik].filter(Boolean).join(" · "));
  for (const row of acts)
    if (!found.has(row.projectId))
      found.set(row.projectId, `${actName(row)}: …${row.text.trim()}…`);
  return found;
}
