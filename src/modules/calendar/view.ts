import "server-only";

import type { EventView } from "@/components/calendar/event-sheet";
import type { EventFormOptions } from "@/components/calendar/event-form";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { sofiaParts } from "@/lib/sofia-time";
import {
  listEventProjects,
  listProceedingOptions,
  listTeam,
  type CalendarEvent,
} from "@/modules/calendar/queries";

const instanceShort: Record<string, string> = {
  first: "I инст.",
  appeal: "II инст.",
  cassation: "ВКС/ВАС",
  enforcement: "Изпълнение",
  pretrial: "Досъдебно",
  other: "Извън съда",
};
const dayLabel = new Intl.DateTimeFormat("bg-BG", {
  weekday: "short",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

/** Server rows to what the browser needs: Sofia dates and times as strings, no Date objects. */
export function toEventView(event: CalendarEvent): EventView {
  const start = sofiaParts(event.startsAt);
  const end = event.endsAt ? sofiaParts(event.endsAt) : null;
  const time = event.allDay ? null : start.time;
  return {
    id: event.id,
    kind: event.kind,
    title: event.title,
    location: event.location,
    notes: event.notes,
    date: start.date,
    time,
    endTime: end && !event.allDay ? end.time : null,
    whenLabel: `${dayLabel.format(event.startsAt)}${time ? `, ${time}${end ? `–${end.time}` : ""}` : ", цял ден"}`,
    status: event.status,
    outcomeNote: event.outcomeNote,
    clientVisible: event.clientVisible,
    personal: event.personal,
    assigneeUserId: event.assigneeUserId,
    assigneeName: event.assigneeName,
    projectId: event.projectId,
    projectName: event.projectName,
    proceedingId: event.proceedingId,
    proceedingLabel: event.proceedingLabel,
    postponedToId: event.postponedToId,
    seriesId: event.seriesId,
    fromCourt: event.fromCourt,
    reminders: event.reminders.map((item) => ({
      minutes: item.minutes,
      recipient: item.recipient,
      // Older reminders have no outcome: a set sent_at meant sent.
      state: item.outcome ?? (item.sentAt ? "sent" : "pending"),
    })),
  };
}

export async function eventFormOptions(
  context: TenantContext,
): Promise<EventFormOptions> {
  const [projects, proceedings, team] = await Promise.all([
    listEventProjects(context),
    listProceedingOptions(context.organizationId),
    listTeam(context.organizationId),
  ]);
  return {
    projects,
    proceedings: proceedings.map((item) => ({
      id: item.id,
      projectId: item.projectId,
      label: [instanceShort[item.instance], item.caseNumber, item.court]
        .filter(Boolean)
        .join(" · "),
    })),
    team,
    currentUserId: context.userId,
    portal: context.features.portalMode !== "off",
  };
}
