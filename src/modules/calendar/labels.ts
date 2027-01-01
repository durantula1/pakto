import type {
  CalendarEventKind,
  CalendarEventStatus,
  ReminderRecipient,
} from "@/db/schema";

export const eventKinds: CalendarEventKind[] = [
  "hearing",
  "deadline",
  "meeting",
  "task",
  "other",
];

/** Law firms say "Заседание"; other firms get "Оглед / посещение" in its place. */
export function eventKindLabel(kind: CalendarEventKind, legal: boolean) {
  const labels: Record<CalendarEventKind, string> = {
    hearing: legal ? "Заседание" : "Оглед",
    deadline: "Срок",
    meeting: "Среща",
    task: "Задача",
    other: "Друго",
  };
  return labels[kind];
}

/** Finished with a box in "Днес". A hearing or a meeting takes a note of what happened, so it has none. */
export const checkableKinds: CalendarEventKind[] = ["deadline", "task"];

/** What a lawyer may keep for themselves ("Лично"). */
export const personalKinds: CalendarEventKind[] = ["meeting", "task", "other"];

/** A law firm's colours by kind, the same in "Календар", "Днес" and the case. */
export const eventKindSoftTone: Record<CalendarEventKind, string> = {
  hearing: "bg-blue-tint text-blue",
  deadline: "bg-late-tint text-late-ink",
  meeting: "bg-ok-tint text-ok-ink",
  task: "bg-warn-tint text-warn-ink",
  other: "bg-muted text-muted-foreground",
};

/** A law firm's event in the week and the month: the soft fill with a strip of the full colour. */
export const eventKindBlockTone: Record<CalendarEventKind, string> = {
  hearing: "border-l-blue bg-blue-tint",
  deadline: "border-l-late bg-late-tint",
  meeting: "border-l-ok bg-ok-tint",
  task: "border-l-warn bg-warn-tint",
  other: "border-l-muted-foreground bg-muted",
};

/** A deadline or task that passed unmarked is filled, so it is not taken for one still ahead. */
export const overdueBlockTone: Partial<Record<CalendarEventKind, string>> = {
  deadline: "border-l-late-ink bg-late text-white",
  task: "border-l-warn-ink bg-warn text-white",
};

/** Tag classes in the "Ясно" palette: a deadline is the one thing in red. */
export const eventKindTone: Record<CalendarEventKind, string> = {
  hearing: "bg-ink text-paper border-ink",
  deadline: "border-late bg-late-tint text-late-ink",
  meeting: "border-blue bg-blue-tint text-blue",
  task: "border-ink text-ink",
  other: "border-border text-muted-foreground",
};

export const eventStatusLabels: Record<CalendarEventStatus, string> = {
  scheduled: "Предстои",
  done: "Проведено",
  postponed: "Отложено",
  cancelled: "Отменено",
};

/** A law firm marks a deadline or a task "Изпълнено"; a hearing or a meeting is "Проведено". */
export function eventStatusLabel(
  event: { status: CalendarEventStatus; kind: CalendarEventKind },
  legal: boolean,
) {
  return legal && event.status === "done" && checkableKinds.includes(event.kind)
    ? "Изпълнено"
    : eventStatusLabels[event.status];
}

/** Minutes before the start, with the words shown in the form. */
export const reminderChoices = [
  { minutes: 15, label: "15 минути преди" },
  { minutes: 60, label: "1 час преди" },
  { minutes: 180, label: "3 часа преди" },
  { minutes: 1440, label: "1 ден преди" },
  { minutes: 2880, label: "2 дни преди" },
  { minutes: 10080, label: "1 седмица преди" },
] as const;

export const reminderRecipientLabels: Record<ReminderRecipient, string> = {
  assignee: "До отговорника",
  team: "До целия екип",
  client: "До клиента",
};

/** The longest reminder, 30 days before; the database has the same limit. */
export const maxReminderMinutes = 43_200;

const reminderUnits = [
  [1440, "ден", "дни"],
  [60, "час", "часа"],
  [1, "минута", "минути"],
] as const;

export function reminderLabel(minutes: number) {
  const ready = reminderChoices.find((choice) => choice.minutes === minutes);
  if (ready) return ready.label;
  const [size, one, many] =
    reminderUnits.find(([unit]) => minutes >= unit && minutes % unit === 0) ??
    reminderUnits[2];
  const count = minutes / size;
  return `${count} ${count === 1 ? one : many} преди`;
}
