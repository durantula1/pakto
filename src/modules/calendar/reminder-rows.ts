import type { ReminderRecipient } from "@/db/schema";

/** Staff reminders at each chosen offset; the client gets one, a day before, when asked for. */
export function reminderRows(input: {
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
