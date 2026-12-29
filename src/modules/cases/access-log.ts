import "server-only";

import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  authUsers,
  caseAccessLog,
  organizationMembers,
  profiles,
  projectContacts,
  type CaseAccessAction,
} from "@/db/schema";

/** The same person doing the same thing again within this time is one line, not many. */
const REPEAT_MINUTES = 15;

export type CaseAccess = {
  organizationId: string;
  projectId: string;
  userId?: string | null;
  contactId?: string | null;
  action: CaseAccessAction;
  detail?: string | null;
};

/**
 * One line of "Кой е отварял делото". It never stops the person: a failure to write is only logged on the server.
 */
export async function logCaseAccess(entry: CaseAccess) {
  const detail = entry.detail?.slice(0, 300) ?? null;
  const userId = entry.userId ?? null;
  const contactId = entry.contactId ?? null;
  try {
    await getDatabase().transaction(async (tx) => {
      // Two requests at once (a page loading the same file twice) wait for each other, so one line stays.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`access:${entry.projectId}:${userId ?? contactId}`}))`,
      );
      await tx.execute(sql`
      insert into ${caseAccessLog} (organization_id, project_id, user_id, contact_id, action, detail)
      select ${entry.organizationId}::uuid, ${entry.projectId}::uuid, ${userId}::uuid, ${contactId}::uuid, ${entry.action}, ${detail}
      where not exists (
        select 1 from ${caseAccessLog} as seen
        where seen.project_id = ${entry.projectId}::uuid
          and seen.action = ${entry.action}
          and seen.user_id is not distinct from ${userId}::uuid
          and seen.contact_id is not distinct from ${contactId}::uuid
          and seen.detail is not distinct from ${detail}
          and seen.created_at > now() - make_interval(mins => ${REPEAT_MINUTES})
      )
    `);
    });
  } catch (cause) {
    console.error(
      "[case-access]",
      cause instanceof Error ? cause.message : cause,
    );
  }
}

export const accessLabels: Record<CaseAccessAction, string> = {
  open: "Отвори делото",
  view_file: "Прегледа файл",
  download_file: "Изтегли файл",
  download_all: "Изтегли всички файлове",
  portal_open: "Отвори делото от своя линк",
  portal_file: "Отвори файл от своя линк",
};

/** Newest first. The caller has checked that the viewer is an owner. */
export async function listCaseAccess(
  organizationId: string,
  projectId: string,
  { limit, offset = 0 }: { limit: number; offset?: number },
) {
  const rows = await getDatabase()
    .select({
      id: caseAccessLog.id,
      action: caseAccessLog.action,
      detail: caseAccessLog.detail,
      at: caseAccessLog.createdAt,
      isClient: sql<boolean>`${caseAccessLog.contactId} is not null`,
      staffName: profiles.displayName,
      contactName: projectContacts.name,
    })
    .from(caseAccessLog)
    .leftJoin(profiles, eq(profiles.id, caseAccessLog.userId))
    .leftJoin(projectContacts, eq(projectContacts.id, caseAccessLog.contactId))
    .where(
      and(
        eq(caseAccessLog.organizationId, organizationId),
        eq(caseAccessLog.projectId, projectId),
      ),
    )
    .orderBy(desc(caseAccessLog.createdAt), desc(caseAccessLog.id))
    .limit(limit)
    .offset(offset);
  return rows.map(({ staffName, contactName, ...row }) => ({
    ...row,
    who: (row.isClient ? contactName : staffName) ?? "Изтрит профил",
  }));
}

/** Colleagues whose password alone opens the firm's cases. */
export async function membersWithoutSecondCode(organizationId: string) {
  const rows = await getDatabase()
    .select({ name: profiles.displayName })
    .from(organizationMembers)
    .innerJoin(authUsers, eq(authUsers.id, organizationMembers.userId))
    .innerJoin(profiles, eq(profiles.id, organizationMembers.userId))
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.status, "active"),
        eq(authUsers.twoFactorEnabled, false),
        // Someone who signs in only with Google has no password to protect.
        sql`exists (select 1 from app.auth_accounts a where a.user_id = ${authUsers.id} and a.provider_id = 'credential')`,
      ),
    )
    .orderBy(profiles.displayName);
  return rows.map((row) => row.name);
}

/** The log is kept for 12 months (docs/deployment-notes.md, the daily purge). */
export async function purgeOldCaseAccess() {
  const db = getDatabase();
  let removed = 0;
  for (;;) {
    const old = await db
      .select({ id: caseAccessLog.id })
      .from(caseAccessLog)
      .where(lt(caseAccessLog.createdAt, sql`now() - interval '12 months'`))
      .limit(1000);
    if (!old.length) return removed;
    await db.delete(caseAccessLog).where(
      inArray(
        caseAccessLog.id,
        old.map((row) => row.id),
      ),
    );
    removed += old.length;
  }
}
