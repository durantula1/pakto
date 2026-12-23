"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { and, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarFeeds,
  calendarReminders,
  caseProceedings,
  timelineEvents,
  type ReminderRecipient,
} from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import {
  requireModule,
  requireTenantContext,
  type TenantContext,
} from "@/lib/authz/tenant-context";
import { createPortalToken } from "@/lib/crypto/portal-token";
import { appUrl } from "@/lib/env/public";
import { addDays, sofiaParts, sofiaToUtc } from "@/lib/sofia-time";
import { reminderChoices } from "@/modules/calendar/labels";
import {
  maxOccurrences,
  occurrenceDates,
  repeatingKinds,
} from "@/modules/calendar/recurrence";
import { notifyClientOfMove } from "@/modules/calendar/reminders";
import { getEvent } from "@/modules/calendar/queries";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || null);
const allowedMinutes = new Set<number>(
  reminderChoices.map((choice) => choice.minutes),
);

const eventSchema = z.object({
  eventId: z.union([z.literal(""), z.uuid()]).optional(),
  title: z.string().trim().min(2, "Въведи заглавие.").max(200),
  kind: z.enum(
    ["hearing", "deadline", "meeting", "task", "other"],
    "Избери вид.",
  ),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Избери дата."),
  time: z
    .union([
      z.literal(""),
      z.string().regex(/^\d{2}:\d{2}$/, "Часът е във формат 14:30."),
    ])
    .optional(),
  endTime: z
    .union([
      z.literal(""),
      z.string().regex(/^\d{2}:\d{2}$/, "Часът е във формат 15:30."),
    ])
    .optional(),
  location: optional(200),
  notes: optional(4000),
  projectId: z.union([z.literal(""), z.uuid()]).optional(),
  proceedingId: z.union([z.literal(""), z.uuid()]).optional(),
  assignee: z.union([z.literal(""), z.uuid()]).optional(),
  clientVisible: z.literal("on").optional(),
  remindClient: z.literal("on").optional(),
  // A repeating meeting: how often and the last day; `scope` is for editing a series.
  repeat: z.enum(["none", "days", "weeks", "months"]).optional(),
  interval: z.coerce.number().int().min(1).max(30).optional(),
  until: z
    .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .optional(),
  scope: z.enum(["one", "following"]).optional(),
});

type EventInput = z.infer<typeof eventSchema>;

function revalidateCalendar(projectId?: string | null) {
  revalidatePath("/app/calendar");
  revalidatePath("/app");
  if (projectId) revalidatePath(`/app/projects/${projectId}`);
}

/** Staff reminders at each chosen offset; the client gets one, a day before, when asked for. */
function reminderRows(input: {
  eventId: string;
  organizationId: string;
  startsAt: Date;
  minutes: number[];
  remindClient: boolean;
  assigned: boolean;
}) {
  const staff: ReminderRecipient = input.assigned ? "assignee" : "team";
  const rows: { minutes: number; recipient: ReminderRecipient }[] =
    input.minutes.map((minutes) => ({ minutes, recipient: staff }));
  if (input.remindClient) rows.push({ minutes: 1440, recipient: "client" });
  const now = Date.now();
  const all = rows.map((row) => ({
    eventId: input.eventId,
    organizationId: input.organizationId,
    offsetMinutes: row.minutes,
    recipient: row.recipient,
    sendAt: new Date(input.startsAt.getTime() - row.minutes * 60_000),
  }));
  const upcoming = all.filter((row) => row.sendAt.getTime() > now);
  if (input.startsAt.getTime() <= now) return upcoming;
  // Reminders whose moment has passed (a deadline entered late) are not lost: for each staff
  // recipient the closest of them goes out right away, the others are not created.
  const late = all
    .filter((row) => row.sendAt.getTime() <= now && row.recipient !== "client")
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes);
  const sentNow = new Set<string>();
  for (const row of late) {
    if (sentNow.has(row.recipient)) continue;
    sentNow.add(row.recipient);
    upcoming.push({ ...row, sendAt: new Date(now) });
  }
  return upcoming;
}

async function checkProject(
  context: TenantContext,
  projectId: string | null,
  proceedingId: string | null,
) {
  if (!projectId) {
    if (proceedingId) throw new Error("Избери делото на производството.");
    return;
  }
  await requireProjectCapability(context, projectId, "view");
  if (proceedingId) {
    const [proceeding] = await getDatabase()
      .select({ id: caseProceedings.id })
      .from(caseProceedings)
      .where(
        and(
          eq(caseProceedings.id, proceedingId),
          eq(caseProceedings.projectId, projectId),
          eq(caseProceedings.organizationId, context.organizationId),
        ),
      )
      .limit(1);
    if (!proceeding) throw new Error("Производството не е от това дело.");
  }
}

function eventTimes(data: EventInput, date = data.date) {
  const allDay = !data.time;
  const startsAt = sofiaToUtc(date, data.time || "09:00");
  const endsAt =
    data.time && data.endTime ? sofiaToUtc(date, data.endTime) : null;
  if (endsAt && endsAt < startsAt) throw new Error("Краят е преди началото.");
  return { allDay, startsAt, endsAt };
}

/** Creates an event, or saves an existing one (`eventId`). Reminders not yet sent are rebuilt. */
export async function saveEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = eventSchema.parse(Object.fromEntries(formData));
    const minutes = formData
      .getAll("reminder")
      .map(Number)
      .filter((value) => allowedMinutes.has(value));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const projectId = data.projectId || null;
    const proceedingId = data.proceedingId || null;
    await checkProject(context, projectId, proceedingId);
    const { startsAt } = eventTimes(data);
    const clientVisible = Boolean(projectId && data.clientVisible);
    const values = {
      title: data.title,
      kind: data.kind,
      location: data.location,
      notes: data.notes,
      projectId,
      proceedingId,
      assigneeUserId: data.assignee || null,
      clientVisible,
      updatedAt: new Date(),
    };
    const db = getDatabase();
    const reminderInput = {
      organizationId: context.organizationId,
      minutes,
      remindClient: clientVisible && Boolean(data.remindClient),
      assigned: Boolean(values.assigneeUserId),
    };
    const existing = data.eventId
      ? await getEvent(context, data.eventId)
      : null;
    if (data.eventId && !existing) throw new Error("Събитието не е намерено.");
    await db.transaction(async (tx) => {
      if (existing) {
        // "Само това" or, for a series, "това и следващите": the later ones keep their own day,
        // moved by as many days as this one was.
        const targets =
          data.scope === "following" && existing.seriesId
            ? await tx
                .select({
                  id: calendarEvents.id,
                  startsAt: calendarEvents.startsAt,
                })
                .from(calendarEvents)
                .where(
                  and(
                    eq(calendarEvents.organizationId, context.organizationId),
                    eq(calendarEvents.seriesId, existing.seriesId),
                    gte(calendarEvents.startsAt, existing.startsAt),
                    eq(calendarEvents.status, "scheduled"),
                  ),
                )
            : [{ id: existing.id, startsAt: existing.startsAt }];
        const oldDate = sofiaParts(existing.startsAt).date;
        const shift = Math.round(
          (Date.parse(`${data.date}T00:00:00Z`) -
            Date.parse(`${oldDate}T00:00:00Z`)) /
            86_400_000,
        );
        for (const target of targets) {
          const date =
            target.id === existing.id
              ? data.date
              : addDays(sofiaParts(target.startsAt).date, shift);
          const times = eventTimes(data, date);
          await tx
            .update(calendarEvents)
            .set({ ...values, ...times })
            .where(
              and(
                eq(calendarEvents.id, target.id),
                eq(calendarEvents.organizationId, context.organizationId),
              ),
            );
          await tx
            .delete(calendarReminders)
            .where(
              and(
                eq(calendarReminders.eventId, target.id),
                isNull(calendarReminders.sentAt),
              ),
            );
          const rows = reminderRows({
            ...reminderInput,
            eventId: target.id,
            startsAt: times.startsAt,
          });
          if (rows.length)
            await tx
              .insert(calendarReminders)
              .values(rows)
              .onConflictDoNothing();
        }
        return;
      }
      const repeats =
        data.repeat &&
        data.repeat !== "none" &&
        repeatingKinds.includes(data.kind);
      let dates = [data.date];
      if (repeats) {
        if (!data.until) throw new Error("Избери до коя дата да се повтаря.");
        const series = occurrenceDates(
          data.date,
          {
            unit: data.repeat as "days" | "weeks" | "months",
            interval: data.interval ?? 1,
            weekdays: formData
              .getAll("weekday")
              .map(Number)
              .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
          },
          data.until,
        );
        if (series.truncated)
          throw new Error(
            `Най-много ${maxOccurrences} повторения. Избери по-близка крайна дата (последното е ${series.dates.at(-1)!.split("-").reverse().join(".")}).`,
          );
        if (series.dates.length < 2)
          throw new Error("Крайната дата е преди второто повторение.");
        dates = series.dates;
      }
      const seriesId = dates.length > 1 ? randomUUID() : null;
      for (const date of dates) {
        const times = eventTimes(data, date);
        const [row] = await tx
          .insert(calendarEvents)
          .values({
            ...values,
            ...times,
            seriesId,
            organizationId: context.organizationId,
            createdBy: context.userId,
          })
          .returning({ id: calendarEvents.id });
        const rows = reminderRows({
          ...reminderInput,
          eventId: row!.id,
          startsAt: times.startsAt,
        });
        if (rows.length)
          await tx.insert(calendarReminders).values(rows).onConflictDoNothing();
      }
      if (projectId) {
        await tx.insert(timelineEvents).values({
          organizationId: context.organizationId,
          projectId,
          actorType: "staff",
          actorId: context.userId,
          eventType: "calendar_event_created",
          visibility: "internal",
          metadata: {
            title: data.title,
            kind: data.kind,
            startsAt: startsAt.toISOString(),
          },
        });
      }
    });
    revalidateCalendar(projectId);
  }, "Събитието не беше запазено. Опитай отново.");
}

export async function deleteEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { eventId, scope } = z
      .object({
        eventId: z.uuid(),
        scope: z.enum(["one", "following"]).optional(),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, eventId);
    if (!event) throw new Error("Събитието не е намерено.");
    await getDatabase()
      .delete(calendarEvents)
      .where(
        and(
          eq(calendarEvents.organizationId, context.organizationId),
          scope === "following" && event.seriesId
            ? and(
                eq(calendarEvents.seriesId, event.seriesId),
                gte(calendarEvents.startsAt, event.startsAt),
              )
            : eq(calendarEvents.id, eventId),
        ),
      );
    revalidateCalendar(event.projectId);
  }, "Събитието не беше изтрито.");
}

/** "Проведено", with an optional note of what happened. */
export async function completeEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const parsed = z
      .object({ eventId: z.uuid(), note: optional(2000) })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, parsed.eventId);
    if (!event) throw new Error("Събитието не е намерено.");
    await getDatabase()
      .update(calendarEvents)
      .set({ status: "done", outcomeNote: parsed.note, updatedAt: new Date() })
      .where(
        and(
          eq(calendarEvents.id, event.id),
          eq(calendarEvents.organizationId, context.organizationId),
        ),
      );
    revalidateCalendar(event.projectId);
  }, "Не беше запазено.");
}

/**
 * "Отложено за …": closes this hearing as postponed and creates the next one with the same case,
 * place, people and reminders. A client who sees the case gets one email about the new date.
 */
export async function postponeEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const parsed = z
      .object({
        eventId: z.uuid(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Избери новата дата."),
        time: z
          .union([
            z.literal(""),
            z.string().regex(/^\d{2}:\d{2}$/, "Часът е във формат 10:30."),
          ])
          .optional(),
        note: optional(2000),
        notifyClient: z.literal("on").optional(),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, parsed.eventId);
    if (!event) throw new Error("Събитието не е намерено.");
    if (event.status !== "scheduled")
      throw new Error("Събитието вече е приключено.");
    const startsAt = sofiaToUtc(parsed.date, parsed.time || "09:00");
    if (startsAt <= event.startsAt)
      throw new Error("Новата дата трябва да е след старата.");
    const duration = event.endsAt
      ? event.endsAt.getTime() - event.startsAt.getTime()
      : null;
    const db = getDatabase();
    const nextId = await db.transaction(async (tx) => {
      const [next] = await tx
        .insert(calendarEvents)
        .values({
          organizationId: context.organizationId,
          projectId: event.projectId,
          proceedingId: event.proceedingId,
          kind: event.kind,
          title: event.title,
          location: event.location,
          notes: event.notes,
          startsAt,
          endsAt:
            duration !== null ? new Date(startsAt.getTime() + duration) : null,
          allDay: !parsed.time,
          assigneeUserId: event.assigneeUserId,
          createdBy: context.userId,
          clientVisible: event.clientVisible,
        })
        .returning({ id: calendarEvents.id });
      await tx
        .update(calendarEvents)
        .set({
          status: "postponed",
          outcomeNote: parsed.note,
          postponedToId: next!.id,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(calendarEvents.id, event.id),
            eq(calendarEvents.organizationId, context.organizationId),
          ),
        );
      const rows = reminderRows({
        eventId: next!.id,
        organizationId: context.organizationId,
        startsAt,
        minutes: [
          ...new Set(
            event.reminders
              .filter((reminder) => reminder.recipient !== "client")
              .map((reminder) => reminder.minutes),
          ),
        ],
        remindClient: event.reminders.some(
          (reminder) => reminder.recipient === "client",
        ),
        assigned: Boolean(event.assigneeUserId),
      });
      if (rows.length)
        await tx.insert(calendarReminders).values(rows).onConflictDoNothing();
      if (event.projectId) {
        await tx.insert(timelineEvents).values({
          organizationId: context.organizationId,
          projectId: event.projectId,
          actorType: "staff",
          actorId: context.userId,
          eventType: "calendar_event_postponed",
          visibility: event.clientVisible ? "client" : "internal",
          metadata: {
            title: event.title,
            from: event.startsAt.toISOString(),
            to: startsAt.toISOString(),
          },
        });
      }
      return next!.id;
    });
    if (
      parsed.notifyClient &&
      event.clientVisible &&
      event.projectId &&
      context.features.portalMode !== "off"
    ) {
      await notifyClientOfMove({
        organizationId: context.organizationId,
        projectId: event.projectId,
        title: event.title,
        startsAt,
        location: event.location,
      });
    }
    revalidateCalendar(event.projectId);
    return nextId;
  }, "Не беше отложено. Опитай отново.");
}

export type FeedState = { error?: string; url?: string };

/**
 * A private .ics address for Google, Apple or Outlook calendar. A new one replaces the old one, which
 * stops working at once. The token is shown once; only its hash is stored.
 */
export async function createFeedAction(): Promise<FeedState> {
  try {
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const { token, tokenHash } = createPortalToken();
    const db = getDatabase();
    await db.transaction(async (tx) => {
      await tx
        .update(calendarFeeds)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(calendarFeeds.organizationId, context.organizationId),
            eq(calendarFeeds.userId, context.userId),
            isNull(calendarFeeds.revokedAt),
          ),
        );
      await tx.insert(calendarFeeds).values({
        organizationId: context.organizationId,
        userId: context.userId,
        tokenHash,
      });
    });
    revalidatePath("/app/calendar");
    return { url: appUrl(`/api/calendar/${token}`).toString() };
  } catch (cause) {
    return {
      error:
        cause instanceof Error ? cause.message : "Адресът не беше създаден.",
    };
  }
}

export async function revokeFeedAction(): Promise<ActionResult> {
  return attempt(async () => {
    const context = await requireTenantContext();
    await getDatabase()
      .update(calendarFeeds)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(calendarFeeds.organizationId, context.organizationId),
          eq(calendarFeeds.userId, context.userId),
          isNull(calendarFeeds.revokedAt),
        ),
      );
    revalidatePath("/app/calendar");
  }, "Календарът не беше изключен.");
}
