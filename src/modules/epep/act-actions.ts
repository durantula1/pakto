"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarReminders,
  caseProceedings,
  epepActs,
  timelineEvents,
} from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import {
  requireModule,
  requireTenantContext,
} from "@/lib/authz/tenant-context";
import { computeDeadline, deadlineTemplates } from "@/lib/legal-deadlines";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { addDays, sofiaToUtc } from "@/lib/sofia-time";
import { reminderRows } from "@/modules/calendar/reminder-rows";
import { actDeadlineTitle, actName } from "@/modules/epep/acts";

/** Days before "Връчено ли ти е?" is asked again after "Още не". */
const ASK_AGAIN_DAYS = 3;

async function ownAct(actId: string) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Актовете са за адвокатски кантори.");
  const [act] = await getDatabase()
    .select({
      id: epepActs.id,
      kind: epepActs.kind,
      number: epepActs.number,
      signedOn: epepActs.signedOn,
      deadlineEventId: epepActs.deadlineEventId,
      proceedingId: caseProceedings.id,
      projectId: caseProceedings.projectId,
    })
    .from(epepActs)
    .innerJoin(caseProceedings, eq(caseProceedings.id, epepActs.proceedingId))
    .where(
      and(
        eq(epepActs.id, actId),
        eq(epepActs.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!act) throw new Error("Актът не е намерен.");
  await requireProjectCapability(context, act.projectId, "view");
  return { context, act };
}

function refresh(projectId: string) {
  revalidatePath("/app");
  revalidatePath("/app/calendar");
  revalidatePath(`/app/projects/${projectId}`);
}

/** "Още не, питай ме пак": the act comes back to "Днес" in three days. */
export async function askActLaterAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { act } = await ownAct(z.uuid().parse(formData.get("actId")));
    await getDatabase()
      .update(epepActs)
      .set({
        serviceState: "waiting",
        askAgainOn: addDays(sofiaTodayIso(), ASK_AGAIN_DAYS),
      })
      .where(eq(epepActs.id, act.id));
    refresh(act.projectId);
  }, "Не беше запазено. Опитай отново.");
}

/** "Не ми трябва срок". */
export async function dismissActAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { act } = await ownAct(z.uuid().parse(formData.get("actId")));
    await getDatabase()
      .update(epepActs)
      .set({ serviceState: "dismissed", askAgainOn: null })
      .where(eq(epepActs.id, act.id));
    refresh(act.projectId);
  }, "Не беше запазено. Опитай отново.");
}

const deadlineSchema = z.object({
  actId: z.uuid(),
  servedOn: z.iso.date("Избери датата на връчване."),
  templateId: z.string().min(1, "Избери срок."),
  amount: z.coerce.number().int().min(1).max(365).optional(),
  unit: z.enum(["days", "weeks", "months"]).optional(),
});

/**
 * "Запиши срока": the last day is counted here again, not taken from the browser. A second save for the same act
 * moves the deadline it already made instead of adding another.
 */
export async function saveActDeadlineAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = deadlineSchema.parse(Object.fromEntries(formData));
    const { context, act } = await ownAct(data.actId);
    requireModule(context, "calendar");
    const today = sofiaTodayIso();
    if (data.servedOn > today)
      throw new Error("Датата на връчване е в бъдещето.");
    if (act.signedOn && data.servedOn < act.signedOn)
      throw new Error("Датата на връчване е преди датата на акта.");
    const template = deadlineTemplates.find(
      (item) => item.id === data.templateId,
    );
    if (!template && data.templateId !== "custom")
      throw new Error("Избери срок.");
    const amount = template?.amount ?? data.amount;
    const unit = template?.unit ?? data.unit;
    if (!amount || !unit) throw new Error("Въведи колко е срокът.");
    const result = computeDeadline(data.servedOn, amount, unit);
    if (result.due < today) throw new Error("Този срок вече е изтекъл.");
    const day = (value: string) => value.split("-").reverse().join(".");
    const startsAt = sofiaToUtc(result.due, "17:00");
    const values = {
      title: actDeadlineTitle(template?.label ?? "Срок", act),
      kind: "deadline" as const,
      status: "scheduled" as const,
      projectId: act.projectId,
      proceedingId: act.proceedingId,
      startsAt,
      allDay: false,
      notes: `${template ? `${template.basis}. ` : ""}${actName(act)}${act.signedOn ? ` от ${day(act.signedOn)}` : ""}. ${template?.start ?? "Връчено на"} ${day(data.servedOn)}.${result.moved.length ? ` Изтичаше на ${day(result.nominal)} (${result.moved.map((item) => item.reason).join(", ")}), пренесено на следващия работен ден.` : ""}`,
      updatedAt: new Date(),
    };
    await getDatabase().transaction(async (tx) => {
      const [existing] = act.deadlineEventId
        ? await tx
            .update(calendarEvents)
            .set(values)
            .where(
              and(
                eq(calendarEvents.id, act.deadlineEventId),
                eq(calendarEvents.organizationId, context.organizationId),
              ),
            )
            .returning({
              id: calendarEvents.id,
              assignee: calendarEvents.assigneeUserId,
            })
        : [];
      const event =
        existing ??
        (
          await tx
            .insert(calendarEvents)
            .values({
              ...values,
              organizationId: context.organizationId,
              createdBy: context.userId,
            })
            .returning({
              id: calendarEvents.id,
              assignee: calendarEvents.assigneeUserId,
            })
        )[0]!;
      if (existing)
        await tx
          .delete(calendarReminders)
          .where(eq(calendarReminders.eventId, event.id));
      const rows = reminderRows({
        eventId: event.id,
        organizationId: context.organizationId,
        startsAt,
        minutes: [10080, 1440],
        remindClient: false,
        assigned: Boolean(event.assignee),
      });
      if (rows.length)
        await tx.insert(calendarReminders).values(rows).onConflictDoNothing();
      await tx
        .update(epepActs)
        .set({
          serviceState: "deadline",
          servedOn: data.servedOn,
          askAgainOn: null,
          deadlineEventId: event.id,
        })
        .where(eq(epepActs.id, act.id));
      if (!existing)
        await tx.insert(timelineEvents).values({
          organizationId: context.organizationId,
          projectId: act.projectId,
          actorType: "staff",
          actorId: context.userId,
          eventType: "calendar_event_created",
          visibility: "internal",
          metadata: {
            title: values.title,
            kind: "deadline",
            startsAt: startsAt.toISOString(),
          },
        });
    });
    refresh(act.projectId);
  }, "Срокът не беше запазен. Опитай отново.");
}
