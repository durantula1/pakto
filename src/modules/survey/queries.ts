import "server-only";

import { and, eq, isNull, sql, type SQLWrapper } from "drizzle-orm";

import { getDatabase } from "@/db";
import { profiles, surveyResponses } from "@/db/schema";
import { realOrganization, realUser } from "@/modules/platform-admin/queries";
import { SURVEY, SURVEY_ALSO, SURVEY_SINCE, surveyIsOpen } from "./config";

/** Joined before the survey started, or added to it by name; over the profile's `created_at` and `email`. */
function joinedInTime(createdAt: SQLWrapper, email: SQLWrapper) {
  return sql`(${createdAt} < ${SURVEY_SINCE.toISOString()}::timestamptz
    or encode(sha256(convert_to(lower(${email}), 'UTF8')), 'hex') in ${SURVEY_ALSO})`;
}

/** The survey is open and this person is one of those it asks. */
export async function isInvited(userId: string) {
  if (!surveyIsOpen()) return false;
  const [row] = await getDatabase()
    .select({ id: profiles.id })
    .from(profiles)
    .where(
      and(
        eq(profiles.id, userId),
        joinedInTime(profiles.createdAt, profiles.email),
      ),
    )
    .limit(1);
  return !!row;
}

/**
 * Whether to open the survey now: invited and not answered yet. Closing it with the X leaves a row without a
 * rating, which counts in the admin numbers but does not stop it from opening at the next visit.
 */
export async function surveyIsDue(userId: string) {
  if (!surveyIsOpen()) return false;
  const [row] = await getDatabase()
    .select({ id: profiles.id })
    .from(profiles)
    .leftJoin(
      surveyResponses,
      and(
        eq(surveyResponses.userId, profiles.id),
        eq(surveyResponses.survey, SURVEY),
      ),
    )
    .where(
      and(
        eq(profiles.id, userId),
        joinedInTime(profiles.createdAt, profiles.email),
        isNull(surveyResponses.rating),
      ),
    )
    .limit(1);
  return !!row;
}

export type SurveyAnswer = {
  userId: string;
  name: string;
  email: string | null;
  organizationName: string;
  legal: boolean;
  /** null = closed without an answer. */
  rating: number | null;
  areas: string[];
  comment: string | null;
  createdAt: Date;
};

/**
 * Every answer across all companies, for /app/admin/survey only: call `requirePlatformAdmin()` first.
 * The operators' own accounts are left out, as in the other admin numbers.
 */
export async function adminSurveyResults() {
  const db = getDatabase();
  const [answers, invited] = await Promise.all([
    db.execute(sql`
      select r.user_id as "userId", p.display_name as "name", p.email, o.name as "organizationName",
        o.vertical = 'legal' as "legal", r.rating, r.areas, r.comment, r.created_at as "createdAt"
      from app.survey_responses r
      join app.profiles p on p.id = r.user_id
      join app.organizations o on o.id = r.organization_id
      where r.survey = ${SURVEY} and ${realUser(sql`coalesce(p.email, '')`)} and ${realOrganization(sql`o.id`)}
      order by r.created_at desc`) as unknown as Promise<
      (Omit<SurveyAnswer, "createdAt"> & { createdAt: string | Date })[]
    >,
    db.execute(sql`
      select o.vertical = 'legal' as "legal", count(distinct p.id)::int as "people"
      from app.profiles p
      join app.organization_members m on m.user_id = p.id and m.status = 'active'
      join app.organizations o on o.id = m.organization_id
      where ${joinedInTime(sql`p.created_at`, sql`p.email`)} and p.deleted_at is null
        and ${realUser(sql`coalesce(p.email, '')`)} and ${realOrganization(sql`o.id`)}
      group by 1`) as unknown as Promise<{ legal: boolean; people: number }[]>,
  ]);
  return {
    answers: answers.map((row): SurveyAnswer => ({
      ...row,
      createdAt: new Date(row.createdAt),
    })),
    invited: {
      legal: invited.find((row) => row.legal)?.people ?? 0,
      general: invited.find((row) => !row.legal)?.people ?? 0,
    },
  };
}
