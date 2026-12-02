import "server-only";

import { and, asc, eq, gte, isNull, ne, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarFeeds,
  organizationMembers,
  organizations,
  projectMembers,
  projects,
} from "@/db/schema";
import { hashPortalToken } from "@/lib/crypto/portal-token";
import { appUrl } from "@/lib/env/public";
import { addDays, sofiaParts } from "@/lib/sofia-time";
import { eventKindLabel } from "@/modules/calendar/labels";

/** RFC 5545 text: backslash, comma, semicolon and newlines escaped. */
function text(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function utc(value: Date) {
  return value
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** Lines longer than 75 octets continue on the next line after a space. */
function fold(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    if (Buffer.byteLength(current + char, "utf8") > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
    }
    current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * The member's calendar as an .ics file for Google, Apple or Outlook: their own events and the
 * team's, of the cases they can see, from 60 days back. Read-only: changes are made in Pakto.
 */
export async function calendarFeed(token: string) {
  const db = getDatabase();
  const [feed] = await db
    .select({
      organizationId: calendarFeeds.organizationId,
      userId: calendarFeeds.userId,
      name: organizations.name,
      vertical: organizations.vertical,
      role: organizationMembers.role,
      allProjects: organizationMembers.allProjects,
    })
    .from(calendarFeeds)
    .innerJoin(
      organizations,
      and(
        eq(organizations.id, calendarFeeds.organizationId),
        eq(organizations.calendarEnabled, true),
      ),
    )
    .innerJoin(
      organizationMembers,
      and(
        eq(organizationMembers.organizationId, calendarFeeds.organizationId),
        eq(organizationMembers.userId, calendarFeeds.userId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .where(
      and(
        eq(calendarFeeds.tokenHash, hashPortalToken(token)),
        isNull(calendarFeeds.revokedAt),
      ),
    )
    .limit(1);
  if (!feed) return null;
  const seesAll = feed.role === "owner" || feed.allProjects;
  const since = new Date(Date.now() - 60 * 86_400_000);
  const events = await db
    .select({
      id: calendarEvents.id,
      kind: calendarEvents.kind,
      title: calendarEvents.title,
      location: calendarEvents.location,
      notes: calendarEvents.notes,
      startsAt: calendarEvents.startsAt,
      endsAt: calendarEvents.endsAt,
      allDay: calendarEvents.allDay,
      status: calendarEvents.status,
      updatedAt: calendarEvents.updatedAt,
      projectName: projects.name,
    })
    .from(calendarEvents)
    .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
    .where(
      and(
        eq(calendarEvents.organizationId, feed.organizationId),
        gte(calendarEvents.startsAt, since),
        ne(calendarEvents.status, "postponed"),
        or(
          eq(calendarEvents.assigneeUserId, feed.userId),
          isNull(calendarEvents.assigneeUserId),
        ),
        seesAll
          ? undefined
          : or(
              isNull(calendarEvents.projectId),
              sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${calendarEvents.projectId} and pm.user_id = ${feed.userId})`,
            ),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt))
    .limit(2000);

  const legal = feed.vertical === "legal";
  const host = appUrl("/").host;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pakto//Calendar//BG",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(`Pakto · ${feed.name}`)}`,
    "X-WR-TIMEZONE:Europe/Sofia",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const event of events) {
    const kind = eventKindLabel(event.kind, legal);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@${host}`,
      `DTSTAMP:${utc(event.updatedAt)}`,
    );
    if (event.allDay) {
      const day = sofiaParts(event.startsAt).date;
      lines.push(
        `DTSTART;VALUE=DATE:${day.replace(/-/g, "")}`,
        `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, "")}`,
      );
    } else {
      lines.push(
        `DTSTART:${utc(event.startsAt)}`,
        `DTEND:${utc(event.endsAt ?? new Date(event.startsAt.getTime() + (event.kind === "deadline" ? 30 : 60) * 60_000))}`,
      );
    }
    lines.push(`SUMMARY:${text(`${kind}: ${event.title}`)}`);
    if (event.location) lines.push(`LOCATION:${text(event.location)}`);
    const description = [
      event.projectName
        ? `${legal ? "Дело" : "Проект"}: ${event.projectName}`
        : "",
      event.notes ?? "",
      appUrl(`/app/calendar?event=${event.id}`).toString(),
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(`DESCRIPTION:${text(description)}`);
    if (event.status === "cancelled") lines.push("STATUS:CANCELLED");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
