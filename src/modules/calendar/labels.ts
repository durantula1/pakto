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

export function reminderLabel(minutes: number) {
  return (
    reminderChoices.find((choice) => choice.minutes === minutes)?.label ??
    `${minutes} минути преди`
  );
}
