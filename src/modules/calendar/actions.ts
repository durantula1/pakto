"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarFeeds,
  calendarReminders,
  caseProceedings,
  timelineEvents,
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
import {
  checkableKinds,
  maxReminderMinutes,
  personalKinds,
  reminderChoices,
} from "@/modules/calendar/labels";
import {
  maxOccurrences,
  occurrenceDates,
  repeatingKinds,
} from "@/modules/calendar/recurrence";
import { reminderRows } from "@/modules/calendar/reminder-rows";
import { notifyClientOfMove } from "@/modules/calendar/reminders";
import { getEvent } from "@/modules/calendar/queries";
import { canBeReserved } from "@/modules/cases/labels";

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
  personal: z.literal("on").optional(),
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

type Tx = Parameters<
  Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
>[0];

/** A new hearing after the case was left for decision: the court is hearing it again. */
async function heardAgain(
  tx: Tx,
  organizationId: string,
  event: { kind: string; proceedingId: string | null; startsAt: Date },
) {
  if (event.kind !== "hearing" || !event.proceedingId) return;
  await tx
    .update(caseProceedings)
    .set({ reservedOn: null, updatedAt: new Date() })
    .where(
      and(
        eq(caseProceedings.id, event.proceedingId),
        eq(caseProceedings.organizationId, organizationId),
        lt(caseProceedings.reservedOn, sofiaParts(event.startsAt).date),
      ),
    );
}

/** "Обявено за решаване" on a hearing: the proceeding waits for the court's decision from that day. */
async function reserveProceeding(
  tx: Tx,
  organizationId: string,
  event: { projectId: string; proceedingId: string | null; startsAt: Date },
) {
  const day = sofiaParts(event.startsAt).date;
  if (day > sofiaParts(new Date()).date)
    throw new Error("Заседанието още не е минало.");
  const pending = await tx
    .select({ id: caseProceedings.id, instance: caseProceedings.instance })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.organizationId, organizationId),
        eq(caseProceedings.projectId, event.projectId),
        inArray(caseProceedings.status, ["pending", "suspended"]),
        event.proceedingId
          ? eq(caseProceedings.id, event.proceedingId)
          : undefined,
      ),
    );
  const inCourt = pending.filter((item) => canBeReserved(item.instance));
  if (inCourt.length !== 1)
    throw new Error(
      inCourt.length
        ? "Делото има няколко висящи производства. Избери производство с „Редактирай“ и опитай пак."
        : "Няма висящо производство в съда по това заседание.",
    );
  await tx
    .update(caseProceedings)
    .set({ status: "pending", reservedOn: day, updatedAt: new Date() })
    .where(eq(caseProceedings.id, inCourt[0]!.id));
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
    const context = await requireTenantContext();
    // A law firm may also write its own time ("45 минути преди").
    const minutes = [
      ...new Set(formData.getAll("reminder").map(Number)),
    ].filter(
      (value) =>
        allowedMinutes.has(value) ||
        (context.features.vertical === "legal" &&
          Number.isInteger(value) &&
          value >= 1 &&
          value <= maxReminderMinutes),
    );
    requireModule(context, "calendar");
    const projectId = data.projectId || null;
    const proceedingId = data.proceedingId || null;
    await checkProject(context, projectId, proceedingId);
    const { startsAt } = eventTimes(data);
    const clientVisible = Boolean(projectId && data.clientVisible);
    const personal = Boolean(
      data.personal &&
      !projectId &&
      context.features.vertical === "legal" &&
      personalKinds.includes(data.kind),
    );
    const values = {
      title: data.title,
      kind: data.kind,
      location: data.location,
      notes: data.notes,
      projectId,
      proceedingId,
      assigneeUserId: personal ? context.userId : data.assignee || null,
      clientVisible,
      personal,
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
        await heardAgain(tx, context.organizationId, {
          kind: data.kind,
          proceedingId,
          startsAt: times.startsAt,
        });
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

/**
 * An event dragged to another day or time. It keeps its length, its people and its reminders, which move with
 * it. A hearing read from ЕПЕП stays where the court put it. With `following` the rest of a series moves too.
 */
export async function moveEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { eventId, date, time, scope } = z
      .object({
        eventId: z.uuid(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]),
        scope: z.enum(["one", "following"]),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, eventId);
    if (!event) throw new Error("Събитието не е намерено.");
    if (event.status !== "scheduled")
      throw new Error("Събитието вече е приключено.");
    if (event.fromCourt)
      throw new Error("Датата на това заседание идва от ЕПЕП.");
    const shift = Math.round(
      (Date.parse(date) - Date.parse(sofiaParts(event.startsAt).date)) /
        86_400_000,
    );
    await getDatabase().transaction(async (tx) => {
      const targets = await tx
        .select({
          id: calendarEvents.id,
          startsAt: calendarEvents.startsAt,
          endsAt: calendarEvents.endsAt,
        })
        .from(calendarEvents)
        .where(
          and(
            eq(calendarEvents.organizationId, context.organizationId),
            eq(calendarEvents.status, "scheduled"),
            scope === "following" && event.seriesId
              ? and(
                  eq(calendarEvents.seriesId, event.seriesId),
                  gte(calendarEvents.startsAt, event.startsAt),
                )
              : eq(calendarEvents.id, event.id),
          ),
        );
      for (const target of targets) {
        const startsAt = sofiaToUtc(
          addDays(sofiaParts(target.startsAt).date, shift),
          event.allDay || !time ? sofiaParts(target.startsAt).time : time,
        );
        await tx
          .update(calendarEvents)
          .set({
            startsAt,
            endsAt: target.endsAt
              ? new Date(
                  startsAt.getTime() +
                    target.endsAt.getTime() -
                    target.startsAt.getTime(),
                )
              : null,
            updatedAt: new Date(),
          })
          .where(eq(calendarEvents.id, target.id));
        await moveReminders(tx, target.id, startsAt, event.kind);
      }
    });
    revalidateCalendar(event.projectId);
  }, "Не беше преместено. Опитай отново.");
}

/**
 * The same reminders around the new time. One already sent goes out again only when its new moment is still
 * ahead; one whose moment has passed is dropped, except for a deadline, where the closest goes out at once.
 */
async function moveReminders(
  tx: Tx,
  eventId: string,
  startsAt: Date,
  kind: string,
) {
  const rows = await tx
    .select()
    .from(calendarReminders)
    .where(eq(calendarReminders.eventId, eventId));
  const now = Date.now();
  const at = (minutes: number) => startsAt.getTime() - minutes * 60_000;
  const passed = rows.filter((row) => at(row.offsetMinutes) <= now);
  const nearest = passed
    .filter((row) => row.recipient !== "client")
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes)[0];
  const sendNow =
    kind === "deadline" && startsAt.getTime() > now && !nearest?.sentAt
      ? nearest
      : undefined;
  for (const row of rows) {
    const sendAt = at(row.offsetMinutes);
    if (sendAt > now || row === sendNow)
      await tx
        .update(calendarReminders)
        .set({
          sendAt: new Date(Math.max(sendAt, now)),
          sentAt: null,
          outcome: null,
          outcomeNote: null,
          attempts: 0,
        })
        .where(eq(calendarReminders.id, row.id));
    else if (!row.sentAt)
      // Kept as skipped, so moving the event back or further away brings it to life again.
      await tx
        .update(calendarReminders)
        .set({
          sendAt: new Date(sendAt),
          sentAt: new Date(),
          outcome: "skipped",
          outcomeNote: "moved",
        })
        .where(eq(calendarReminders.id, row.id));
  }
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
      .object({
        eventId: z.uuid(),
        note: optional(2000),
        reserved: z.literal("on").optional(),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, parsed.eventId);
    if (!event) throw new Error("Събитието не е намерено.");
    const reserve =
      parsed.reserved && event.kind === "hearing" && event.projectId
        ? { ...event, projectId: event.projectId }
        : null;
    if (reserve)
      await requireProjectCapability(context, reserve.projectId, "manage");
    await getDatabase().transaction(async (tx) => {
      await tx
        .update(calendarEvents)
        .set({
          status: "done",
          outcomeNote: parsed.note,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(calendarEvents.id, event.id),
            eq(calendarEvents.organizationId, context.organizationId),
          ),
        );
      if (reserve) await reserveProceeding(tx, context.organizationId, reserve);
    });
    revalidateCalendar(event.projectId);
  }, "Не беше запазено.");
}

/** The box in "Днес": a task or a deadline is finished with one tap, and "Върни" brings it back. */
export async function checkEventAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { eventId, done } = z
      .object({ eventId: z.uuid(), done: z.enum(["true", "false"]) })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    requireModule(context, "calendar");
    const event = await getEvent(context, eventId);
    if (!event || !checkableKinds.includes(event.kind))
      throw new Error("Събитието не е намерено.");
    const finish = done === "true";
    await getDatabase()
      .update(calendarEvents)
      .set({ status: finish ? "done" : "scheduled", updatedAt: new Date() })
      .where(
        and(
          eq(calendarEvents.id, event.id),
          eq(calendarEvents.organizationId, context.organizationId),
          // A cancelled or postponed event is never touched from here.
          eq(calendarEvents.status, finish ? "scheduled" : "done"),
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
          personal: event.personal,
        })
        .returning({ id: calendarEvents.id });
      await heardAgain(tx, context.organizationId, {
        kind: event.kind,
        proceedingId: event.proceedingId,
        startsAt,
      });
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
