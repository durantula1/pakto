import "server-only";

import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarReminders,
  caseCosts,
  caseDetails,
  morningDigests,
  morningPushes,
  organizationMembers,
  organizations,
  profiles,
  projectMembers,
  projects,
  pushSubscriptions,
  registryAlerts,
  registryCompanies,
  type CalendarEventKind,
} from "@/db/schema";
import { dateWithTime } from "@/lib/dates";
import { escapeHtml, LEGAL_EMAIL_MARK, sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/env/public";
import { nonWorkingReason } from "@/lib/legal-deadlines";
import { addDays, sofiaParts, sofiaToUtc, weekday } from "@/lib/sofia-time";
import { eventKindLabel } from "@/modules/calendar/labels";
import {
  notifyProjectStaff,
  projectStaffIds,
} from "@/modules/notifications/staff";
import { sendClientEmail } from "@/modules/notifications/client";
import type { PushKind } from "@/modules/push/config";
import { pushToUsers } from "@/modules/push/send";
import { registryAlertLabels } from "@/modules/registry/labels";

const when = dateWithTime;
const dayName = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Sofia",
});
/** A reminder more than this late (the server was down) is dropped instead of arriving after the event. */
const STALE_MS = 3 * 60 * 60_000;

function staffEmail(input: {
  subject: string;
  heading: string;
  rows: string;
  footer: string;
}) {
  return `<div style="max-width:600px;font-family:Arial,sans-serif;color:#0b0b0b"><div style="border:1px solid #0b0b0b;background:#ffffff"><div style="padding:18px 16px 6px;font-size:24px;font-weight:800;letter-spacing:-0.5px">${escapeHtml(input.heading)}</div>${input.rows}</div><p style="font-size:12px;color:#6d6d68;margin-top:12px">${input.footer}</p></div>`;
}

function row(time: string, title: string, detail: string, late = false) {
  return `<div style="display:block;padding:10px 16px;border-top:1px solid #e5e3dc;${late ? "background:#fbecea;" : ""}"><span style="display:inline-block;width:64px;font-family:'Courier New',monospace;${late ? "color:#c0281c;font-weight:700;" : ""}">${escapeHtml(time)}</span><b>${escapeHtml(title)}</b>${detail ? `<br><span style="margin-left:64px;font-size:13px;color:#6d6d68">${escapeHtml(detail)}</span>` : ""}</div>`;
}

function group(label: string) {
  return `<div style="padding:8px 16px;border-top:1px solid #0b0b0b;font-family:'Courier New',monospace;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6d6d68">${escapeHtml(label)}</div>`;
}

type DueReminder = {
  id: string;
  recipient: "assignee" | "team" | "client";
  offsetMinutes: number;
  eventId: string;
  title: string;
  kind: CalendarEventKind;
  startsAt: Date;
  allDay: boolean;
  location: string | null;
  assigneeUserId: string | null;
  projectId: string | null;
  projectName: string | null;
  organizationId: string;
  organizationName: string;
  vertical: "general" | "legal";
};

/** A failed reminder is tried again on the next runs, this many times in all, then marked failed. */
const MAX_ATTEMPTS = 5;

/**
 * Run every minute by the calendar cron. Each reminder is claimed (sent_at set) before it is emailed,
 * so two overlapping runs never send it twice; the email itself is retried by the outbox. Every
 * claimed reminder ends with an outcome: sent, skipped (with the reason) or, after MAX_ATTEMPTS
 * failed tries, failed. A failed try releases the claim so the next run tries again.
 */
export async function runCalendarReminders(now = new Date()) {
  const db = getDatabase();
  const due = await db
    .select({
      id: calendarReminders.id,
      recipient: calendarReminders.recipient,
      offsetMinutes: calendarReminders.offsetMinutes,
      attempts: calendarReminders.attempts,
      eventId: calendarEvents.id,
      title: calendarEvents.title,
      kind: calendarEvents.kind,
      startsAt: calendarEvents.startsAt,
      allDay: calendarEvents.allDay,
      location: calendarEvents.location,
      assigneeUserId: calendarEvents.assigneeUserId,
      projectId: calendarEvents.projectId,
      projectName: projects.name,
      organizationId: organizations.id,
      organizationName: organizations.name,
      vertical: organizations.vertical,
    })
    .from(calendarReminders)
    .innerJoin(calendarEvents, eq(calendarEvents.id, calendarReminders.eventId))
    .innerJoin(
      organizations,
      eq(organizations.id, calendarReminders.organizationId),
    )
    .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
    .where(
      and(
        isNull(calendarReminders.sentAt),
        lte(calendarReminders.sendAt, now),
        eq(calendarEvents.status, "scheduled"),
        eq(organizations.calendarEnabled, true),
      ),
    )
    .orderBy(asc(calendarReminders.sendAt))
    .limit(200);

  let sent = 0;
  let dropped = 0;
  let failed = 0;
  for (const reminder of due as (DueReminder & { attempts: number })[]) {
    const [claimed] = await db
      .update(calendarReminders)
      .set({ sentAt: now, attempts: sql`${calendarReminders.attempts} + 1` })
      .where(
        and(
          eq(calendarReminders.id, reminder.id),
          isNull(calendarReminders.sentAt),
        ),
      )
      .returning({
        id: calendarReminders.id,
        sendAt: calendarReminders.sendAt,
        attempts: calendarReminders.attempts,
      });
    if (!claimed) continue;
    // A deadline that has not passed yet is still worth a late reminder; other events are not.
    const late = now.getTime() - claimed.sendAt.getTime() > STALE_MS;
    const skip =
      reminder.startsAt < now
        ? "event_started"
        : late && reminder.kind !== "deadline"
          ? "late"
          : null;
    if (skip) {
      dropped++;
      await db
        .update(calendarReminders)
        .set({ outcome: "skipped", outcomeNote: skip })
        .where(eq(calendarReminders.id, claimed.id));
      continue;
    }
    try {
      const count = await sendReminder(reminder);
      sent += count;
      await db
        .update(calendarReminders)
        .set(
          count
            ? { outcome: "sent", outcomeNote: null }
            : { outcome: "skipped", outcomeNote: "no_recipients" },
        )
        .where(eq(calendarReminders.id, claimed.id));
    } catch (cause) {
      console.error("[calendar-reminder]", reminder.id, cause);
      failed++;
      const last = claimed.attempts >= MAX_ATTEMPTS;
      await db
        .update(calendarReminders)
        .set(
          last
            ? { outcome: "failed", outcomeNote: String(cause).slice(0, 300) }
            : { sentAt: null },
        )
        .where(eq(calendarReminders.id, claimed.id));
    }
  }
  // Reminders of events that were cancelled, done or postponed are closed without sending.
  await db
    .update(calendarReminders)
    .set({ sentAt: now, outcome: "skipped", outcomeNote: "event_closed" })
    .where(
      and(
        isNull(calendarReminders.sentAt),
        lte(calendarReminders.sendAt, now),
        sql`exists (select 1 from ${calendarEvents} e where e.id = ${calendarReminders.eventId} and e.status <> 'scheduled')`,
      ),
    );
  return { due: due.length, sent, dropped, failed };
}

async function staffRecipients(reminder: DueReminder) {
  const db = getDatabase();
  const ids =
    reminder.recipient === "assignee" && reminder.assigneeUserId
      ? [reminder.assigneeUserId]
      : reminder.projectId
        ? await projectStaffIds(db, reminder.organizationId, reminder.projectId)
        : (
            await db
              .select({ userId: organizationMembers.userId })
              .from(organizationMembers)
              .where(
                and(
                  eq(
                    organizationMembers.organizationId,
                    reminder.organizationId,
                  ),
                  eq(organizationMembers.status, "active"),
                ),
              )
          ).map((member) => member.userId);
  if (!ids.length) return [];
  return db
    .select({
      id: profiles.id,
      email: profiles.email,
      name: profiles.displayName,
    })
    .from(profiles)
    .where(and(inArray(profiles.id, ids), isNull(profiles.deletedAt)));
}

function startsText(reminder: { startsAt: Date; allDay: boolean }) {
  return reminder.allDay
    ? dayName.format(reminder.startsAt)
    : when.format(reminder.startsAt);
}

/** The reminders that also go to the phone, and the switch each one follows. */
const reminderPushKinds: Partial<Record<CalendarEventKind, PushKind>> = {
  deadline: "deadline",
  hearing: "agenda",
  meeting: "agenda",
};

/** "Днес в 10:00", "Утре в 10:00", otherwise the date. */
function soonText(
  event: { startsAt: Date; allDay: boolean },
  now = new Date(),
) {
  const { date, time } = sofiaParts(event.startsAt);
  const today = sofiaParts(now).date;
  const day =
    date === today ? "Днес" : date === addDays(today, 1) ? "Утре" : null;
  if (!day) return startsText(event);
  return event.allDay ? day : `${day} в ${time}`;
}

async function sendReminder(reminder: DueReminder) {
  const legal = reminder.vertical === "legal";
  const kind = eventKindLabel(reminder.kind, legal);
  const detail = [reminder.projectName, reminder.location]
    .filter(Boolean)
    .join(" · ");
  if (reminder.recipient === "client") {
    if (!reminder.projectId) return 0;
    const ok = await sendClientEmail(reminder.projectId, {
      subject: `Напомняне: ${kind.toLowerCase()} на ${startsText(reminder)}`,
      intro: `${reminder.organizationName} Ви напомня за предстоящо събитие по ${legal ? "делото" : "проекта"} „${reminder.projectName}“.`,
      facts: [
        ["Какво", reminder.title],
        ["Кога", startsText(reminder)],
        ...(reminder.location
          ? [["Къде", reminder.location] as [string, string]]
          : []),
      ],
      cta: legal ? "Отворете делото" : "Отворете проекта",
      outro: legal
        ? "Ако имате въпрос, обадете се на адвоката си."
        : "Ако имате въпрос, можете да го зададете писмено в портала.",
      outsideCourt: {
        intro: `${reminder.organizationName} Ви напомня за предстоящо събитие по казуса „${reminder.projectName}“.`,
        cta: "Отворете казуса",
      },
    });
    return ok ? 1 : 0;
  }
  const people = await staffRecipients(reminder);
  const link = appUrl(`/app/calendar?event=${reminder.eventId}`).toString();
  const subject =
    reminder.kind === "deadline"
      ? `Срок: ${reminder.title} · ${startsText(reminder)}`
      : `${kind}: ${reminder.title} · ${startsText(reminder)}`;
  let count = 0;
  for (const person of people) {
    if (!person.email) continue;
    await sendEmail({
      kind: "reminder",
      retry: true,
      to: person.email,
      subject,
      text: `${kind}: ${reminder.title}\n${startsText(reminder)}${detail ? `\n${detail}` : ""}\n\nВ календара: ${link}\n\n— Pakto, ${reminder.organizationName}`,
      html:
        (legal ? LEGAL_EMAIL_MARK : "") +
        staffEmail({
          subject,
          heading: kind,
          rows:
            row(
              reminder.allDay ? "цял ден" : sofiaParts(reminder.startsAt).time,
              reminder.title,
              [startsText(reminder), detail].filter(Boolean).join(" · "),
              reminder.kind === "deadline",
            ) +
            `<div style="padding:12px 16px;border-top:1px solid #0b0b0b"><a href="${link}" style="color:#1d36ff;font-weight:600">Отвори в календара</a></div>`,
          footer: `Напомняне от Pakto за ${escapeHtml(reminder.organizationName)}. Напомнянията се задават във всяко събитие.`,
        }),
    });
    count++;
  }
  // The phone gets no title: it often carries the client's name, and the screen may be locked.
  const pushKind = legal ? reminderPushKinds[reminder.kind] : undefined;
  if (pushKind)
    await pushToUsers(
      people.map((person) => person.id),
      pushKind,
      {
        ...(reminder.kind === "deadline"
          ? {
              title: "Наближава срок",
              body: `Изтича на ${startsText(reminder)}`,
              tag: reminder.eventId,
            }
          : {
              title:
                reminder.kind === "hearing"
                  ? "Предстои заседание"
                  : "Предстои среща",
              body: soonText(reminder),
              // Its own tag: with a shared one the hour-before message would silently replace the day-before one.
              tag: `${reminder.eventId}:${reminder.offsetMinutes}`,
              until: reminder.startsAt,
            }),
        href: `/app/calendar?event=${reminder.eventId}`,
      },
    ).catch((cause) => console.error("[reminder-push]", cause));
  return count;
}

/**
 * The working day before a hearing: a case with costs whose list under чл. 80 ГПК is not made since the last
 * change reminds the people who keep the fees. Each hearing is claimed (costs_reminded_at), so it reminds once.
 */
export async function runCostsReminders(now = new Date()) {
  const db = getDatabase();
  const { date, time } = sofiaParts(now);
  if (nonWorkingReason(date) || time < "09:00" || time > "18:00") return 0;
  let next = addDays(date, 1);
  while (nonWorkingReason(next)) next = addDays(next, 1);
  const claimed = await db
    .update(calendarEvents)
    .set({ costsRemindedAt: now })
    .where(
      and(
        eq(calendarEvents.kind, "hearing"),
        eq(calendarEvents.status, "scheduled"),
        isNull(calendarEvents.costsRemindedAt),
        gte(calendarEvents.startsAt, sofiaToUtc(addDays(date, 1))),
        lt(calendarEvents.startsAt, sofiaToUtc(addDays(next, 1))),
        sql`exists (select 1 from ${caseCosts} c join ${caseDetails} d on d.project_id = c.project_id where c.project_id = ${calendarEvents.projectId} and c.organization_id = ${calendarEvents.organizationId} and (d.costs_listed_at is null or c.updated_at > d.costs_listed_at))`,
      ),
    )
    .returning({
      organizationId: calendarEvents.organizationId,
      projectId: calendarEvents.projectId,
      startsAt: calendarEvents.startsAt,
    });
  for (const hearing of claimed) {
    if (!hearing.projectId) continue;
    const [project] = await db
      .select({ name: projects.name })
      .from(projects)
      .where(
        and(
          eq(projects.id, hearing.projectId),
          eq(projects.organizationId, hearing.organizationId),
        ),
      )
      .limit(1);
    if (!project) continue;
    await notifyProjectStaff(db, {
      organizationId: hearing.organizationId,
      projectId: hearing.projectId,
      eventType: "costs_reminder",
      permission: "payments.record",
      title: "Списъкът на разноските не е направен",
      body: `${project.name}: заседанието е на ${when.format(hearing.startsAt)}. Списъкът по чл. 80 ГПК се подава най-късно до края на последното заседание.`,
      push: `Заседанието е на ${when.format(hearing.startsAt)}`,
      href: `/app/projects/${hearing.projectId}?tab=payments`,
    });
  }
  return claimed.length;
}

/** A client who sees the case learns the new date of a postponed hearing. */
export async function notifyClientOfMove(input: {
  organizationId: string;
  projectId: string;
  title: string;
  startsAt: Date;
  location: string | null;
}) {
  const [organization] = await getDatabase()
    .select({ name: organizations.name, vertical: organizations.vertical })
    .from(organizations)
    .where(eq(organizations.id, input.organizationId))
    .limit(1);
  if (!organization) return;
  const legal = organization.vertical === "legal";
  await sendClientEmail(input.projectId, {
    subject: `Нова дата: ${input.title} · ${when.format(input.startsAt)}`,
    intro: `${organization.name} Ви уведомява, че „${input.title}“ е отложено. Новата дата е ${when.format(input.startsAt)}.`,
    facts: [
      ["Нова дата", when.format(input.startsAt)],
      ...(input.location ? [["Къде", input.location] as [string, string]] : []),
    ],
    cta: legal ? "Отворете делото" : "Отворете проекта",
    outsideCourt: { cta: "Отворете казуса" },
  }).catch((cause) => console.error("[calendar-move]", cause));
}

/**
 * The 7:30 "Днес и утре" email, Monday to Friday, to each member of a company that has it on.
 * Each member gets their own events and the team's (no assignee), today's and tomorrow's, plus the
 * deadlines of the next 7 days. Nobody gets an empty email. `morning_digests` keeps it to one a day.
 */
export async function runMorningDigests(now = new Date()) {
  const today = sofiaParts(now).date;
  if (weekday(today) > 4) return { companies: 0, sent: 0 };
  // On Friday "утре" is Monday: the weekend is skipped, not hidden.
  const tomorrow = addDays(today, weekday(today) === 4 ? 3 : 1);
  const db = getDatabase();
  const companies = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      vertical: organizations.vertical,
    })
    .from(organizations)
    .where(
      and(
        eq(organizations.calendarEnabled, true),
        eq(organizations.morningDigestEnabled, true),
        isNull(organizations.closureRequestedAt),
      ),
    );
  let sent = 0;
  for (const company of companies) {
    const members = await db
      .select({
        userId: organizationMembers.userId,
        role: organizationMembers.role,
        allProjects: organizationMembers.allProjects,
        email: profiles.email,
      })
      .from(organizationMembers)
      .innerJoin(
        profiles,
        and(
          eq(profiles.id, organizationMembers.userId),
          isNull(profiles.deletedAt),
        ),
      )
      .where(
        and(
          eq(organizationMembers.organizationId, company.id),
          eq(organizationMembers.status, "active"),
        ),
      );
    for (const member of members) {
      if (!member.email) continue;
      try {
        if (await sendDigest(company, member, today, tomorrow, now)) sent++;
      } catch (cause) {
        console.error("[morning-digest]", company.id, member.userId, cause);
      }
    }
  }
  return { companies: companies.length, sent };
}

async function registryNews(
  organizationId: string,
  member: { userId: string },
  seesAll: boolean,
  now: Date,
  today: string,
) {
  const db = getDatabase();
  const since = new Date(
    now.getTime() - (weekday(today) === 0 ? 3 : 1) * 86_400_000,
  );
  const rows = await db
    .select({
      kind: registryAlerts.kind,
      summary: registryAlerts.summary,
      eik: registryAlerts.eik,
      projectIds: registryAlerts.projectIds,
      registryDate: registryAlerts.registryDate,
      name: registryCompanies.name,
    })
    .from(registryAlerts)
    .leftJoin(registryCompanies, eq(registryCompanies.eik, registryAlerts.eik))
    .where(
      and(
        eq(registryAlerts.organizationId, organizationId),
        gte(registryAlerts.createdAt, since),
      ),
    )
    .orderBy(asc(registryAlerts.registryDate));
  if (!rows.length) return [];
  const mine = seesAll
    ? null
    : new Set(
        (
          await db
            .select({ projectId: projectMembers.projectId })
            .from(projectMembers)
            .where(eq(projectMembers.userId, member.userId))
        ).map((row) => row.projectId),
      );
  const ids = [...new Set(rows.flatMap((row) => row.projectIds))];
  const projectNames = new Map(
    ids.length
      ? (
          await db
            .select({ id: projects.id, name: projects.name })
            .from(projects)
            .where(inArray(projects.id, ids))
        ).map((row) => [row.id, row.name])
      : [],
  );
  return rows
    .filter((row) => !mine || row.projectIds.some((id) => mine.has(id)))
    .map((row) => ({
      time: row.registryDate.split("-").reverse().slice(0, 2).join("."),
      title: `${registryAlertLabels[row.kind]}: ${row.name ?? `ЕИК ${row.eik}`}`,
      detail: [
        row.summary,
        ...row.projectIds
          .filter((id) => !mine || mine.has(id))
          .map((id) => projectNames.get(id))
          .filter(Boolean),
      ]
        .join(" · ")
        .slice(0, 300),
      late: row.kind === "insolvency" || row.kind === "deleted",
    }));
}

/** The scheduled events a member sees in the morning: their own and the team's, in the cases they follow. */
function visibleEvents(
  organizationId: string,
  member: { userId: string; role: string; allProjects: boolean },
) {
  return and(
    eq(calendarEvents.organizationId, organizationId),
    eq(calendarEvents.status, "scheduled"),
    or(
      eq(calendarEvents.assigneeUserId, member.userId),
      isNull(calendarEvents.assigneeUserId),
    ),
    member.role === "owner" || member.allProjects
      ? undefined
      : or(
          isNull(calendarEvents.projectId),
          sql`exists (select 1 from ${projectMembers} pm where pm.project_id = ${calendarEvents.projectId} and pm.user_id = ${member.userId})`,
        ),
  );
}

const counted: [CalendarEventKind, string, string][] = [
  ["hearing", "заседание", "заседания"],
  ["meeting", "среща", "срещи"],
  ["deadline", "срок", "срока"],
  ["task", "задача", "задачи"],
  ["other", "друго събитие", "други събития"],
];

/** "2 заседания, 1 среща и 1 срок" */
function countText(events: { kind: CalendarEventKind }[]) {
  const parts = counted.flatMap(([kind, one, many]) => {
    const count = events.filter((event) => event.kind === kind).length;
    return count ? [`${count} ${count === 1 ? one : many}`] : [];
  });
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} и ${parts.at(-1)}`
    : (parts[0] ?? "");
}

/**
 * The 7:30 notification "Днес" on the phone, every day with something in the calendar, for law firms.
 * It has its own switch and does not depend on the morning email. `morning_pushes` keeps it to one a day.
 */
export async function runMorningPushes(now = new Date()) {
  const db = getDatabase();
  const today = sofiaParts(now).date;
  const dayEnd = sofiaToUtc(addDays(today, 1));
  const members = await db
    .select({
      organizationId: organizations.id,
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      allProjects: organizationMembers.allProjects,
    })
    .from(organizationMembers)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationMembers.organizationId),
    )
    .innerJoin(
      profiles,
      and(
        eq(profiles.id, organizationMembers.userId),
        isNull(profiles.deletedAt),
      ),
    )
    .where(
      and(
        eq(organizationMembers.status, "active"),
        eq(organizations.vertical, "legal"),
        eq(organizations.calendarEnabled, true),
        isNull(organizations.closureRequestedAt),
        sql`exists (select 1 from ${pushSubscriptions} s where s.user_id = ${organizationMembers.userId} and 'today' = any(s.kinds))`,
      ),
    );
  let sent = 0;
  for (const member of members) {
    try {
      const events = await db
        .select({
          id: calendarEvents.id,
          kind: calendarEvents.kind,
          startsAt: calendarEvents.startsAt,
          allDay: calendarEvents.allDay,
        })
        .from(calendarEvents)
        .where(
          and(
            visibleEvents(member.organizationId, member),
            gte(calendarEvents.startsAt, now),
            lt(calendarEvents.startsAt, dayEnd),
          ),
        )
        .orderBy(asc(calendarEvents.startsAt));
      if (!events.length) continue;
      const [claimed] = await db
        .insert(morningPushes)
        .values({
          organizationId: member.organizationId,
          userId: member.userId,
          pushDate: today,
        })
        .onConflictDoNothing()
        .returning({ userId: morningPushes.userId });
      if (!claimed) continue;
      // The only event of the day whose own reminder went out minutes ago: a device that got it hears nothing twice.
      const [reminded] =
        events.length === 1
          ? await db
              .select({ id: calendarReminders.id })
              .from(calendarReminders)
              .where(
                and(
                  eq(calendarReminders.eventId, events[0]!.id),
                  eq(calendarReminders.outcome, "sent"),
                  inArray(calendarReminders.recipient, ["assignee", "team"]),
                  gte(
                    calendarReminders.sentAt,
                    new Date(now.getTime() - 10 * 60_000),
                  ),
                ),
              )
              .limit(1)
          : [];
      const first = events.find(
        (event) => !event.allDay && event.kind !== "deadline",
      );
      sent += await pushToUsers(
        [member.userId],
        "today",
        {
          title: "Днес",
          body: `${countText(events)}${first ? `. Начало в ${sofiaParts(first.startsAt).time}` : ""}`,
          href: "/app",
          tag: `today:${member.organizationId}`,
          until: dayEnd,
        },
        reminded ? reminderPushKinds[events[0]!.kind] : undefined,
      );
    } catch (cause) {
      console.error(
        "[morning-push]",
        member.organizationId,
        member.userId,
        cause,
      );
    }
  }
  return { sent };
}

async function sendDigest(
  company: { id: string; name: string; vertical: "general" | "legal" },
  member: {
    userId: string;
    role: string;
    allProjects: boolean;
    email: string | null;
  },
  today: string,
  tomorrow: string,
  now: Date,
) {
  const db = getDatabase();
  const seesAll = member.role === "owner" || member.allProjects;
  const visible = visibleEvents(company.id, member);
  const columns = {
    id: calendarEvents.id,
    kind: calendarEvents.kind,
    title: calendarEvents.title,
    startsAt: calendarEvents.startsAt,
    allDay: calendarEvents.allDay,
    location: calendarEvents.location,
    projectName: projects.name,
  };
  const dayStart = sofiaToUtc(today);
  const afterTomorrow = sofiaToUtc(addDays(tomorrow, 1));
  const weekEnd = sofiaToUtc(addDays(today, 8));
  const events = await db
    .select(columns)
    .from(calendarEvents)
    .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
    .where(
      and(
        visible,
        gte(calendarEvents.startsAt, dayStart),
        lt(calendarEvents.startsAt, afterTomorrow),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt));
  const deadlines = await db
    .select(columns)
    .from(calendarEvents)
    .leftJoin(projects, eq(projects.id, calendarEvents.projectId))
    .where(
      and(
        visible,
        eq(calendarEvents.kind, "deadline"),
        gte(calendarEvents.startsAt, afterTomorrow),
        lt(calendarEvents.startsAt, weekEnd),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt));
  // A law firm also hears what the Commercial Register recorded since the last morning email for companies in
  // the cases this member follows (Monday: since Friday).
  const registry =
    company.vertical === "legal"
      ? await registryNews(company.id, member, seesAll, now, today)
      : [];
  if (!events.length && !deadlines.length && !registry.length) return false;

  const [claimed] = await db
    .insert(morningDigests)
    .values({
      organizationId: company.id,
      userId: member.userId,
      digestDate: today,
    })
    .onConflictDoNothing()
    .returning({ userId: morningDigests.userId });
  if (!claimed) return false;

  const legal = company.vertical === "legal";
  const todays = events.filter(
    (event) => sofiaParts(event.startsAt).date === today,
  );
  const tomorrows = events.filter(
    (event) => sofiaParts(event.startsAt).date !== today,
  );
  const line = (event: (typeof events)[number], dateLabel = false) => {
    const time = event.allDay
      ? dateLabel
        ? sofiaParts(event.startsAt)
            .date.split("-")
            .reverse()
            .slice(0, 2)
            .join(".")
        : "цял ден"
      : dateLabel
        ? sofiaParts(event.startsAt)
            .date.split("-")
            .reverse()
            .slice(0, 2)
            .join(".")
        : sofiaParts(event.startsAt).time;
    const detail = [
      eventKindLabel(event.kind, legal),
      event.projectName,
      event.location,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      time,
      title: event.title,
      detail,
      late:
        event.kind === "deadline" &&
        !dateLabel &&
        sofiaParts(event.startsAt).date === today,
    };
  };
  const sections: [string, ReturnType<typeof line>[]][] = [
    [`Днес · ${dayName.format(now)}`, todays.map((event) => line(event))],
    [
      `${weekday(today) === 4 ? "Понеделник" : "Утре"} · ${dayName.format(sofiaToUtc(tomorrow, "12:00"))}`,
      tomorrows.map((event) => line(event)),
    ],
    ["Срокове до 7 дни", deadlines.map((event) => line(event, true))],
    ["Търговски регистър", registry],
  ];
  const filled = sections.filter(([, items]) => items.length);
  const link = appUrl("/app/calendar").toString();
  const settings = appUrl("/app/settings/organization?tab=modules").toString();
  const count = todays.length;
  await sendEmail({
    kind: "reminder",
    retry: true,
    to: member.email!,
    subject: count
      ? `Днес и утре: ${count} ${count === 1 ? "събитие" : "събития"} днес · Pakto`
      : "Днес и утре · Pakto",
    text: `Днес и утре\n\n${filled.map(([label, items]) => `${label}\n${items.map((item) => `${item.time}  ${item.title}${item.detail ? ` (${item.detail})` : ""}`).join("\n")}`).join("\n\n")}\n\nКалендарът: ${link}\n\n— Pakto, ${company.name}\nСутрешният имейл се спира от Настройки → ${legal ? "Кантора" : "Фирма"} → Модули: ${settings}`,
    html:
      (legal ? LEGAL_EMAIL_MARK : "") +
      staffEmail({
        subject: "Днес и утре",
        heading: "Днес и утре",
        rows:
          filled
            .map(
              ([label, items]) =>
                group(label) +
                items
                  .map((item) =>
                    row(item.time, item.title, item.detail, item.late),
                  )
                  .join(""),
            )
            .join("") +
          `<div style="padding:12px 16px;border-top:1px solid #0b0b0b"><a href="${link}" style="color:#1d36ff;font-weight:600">Отвори календара</a></div>`,
        footer: `${escapeHtml(company.name)} · <a href="${settings}" style="color:#6d6d68">Спри сутрешния имейл</a>`,
      }),
  });
  return true;
}
