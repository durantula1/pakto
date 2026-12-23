import { addDays } from "@/lib/sofia-time";

export type Repeat = "weekly" | "biweekly" | "monthly";

export const repeatChoices: { value: "none" | Repeat; label: string }[] = [
  { value: "none", label: "Не се повтаря" },
  { value: "weekly", label: "Всяка седмица" },
  { value: "biweekly", label: "На всеки две седмици" },
  { value: "monthly", label: "Всеки месец" },
];

/** A series never has more occurrences than this, so one slip cannot fill the calendar. */
export const maxOccurrences = 60;

/**
 * Sofia dates (`YYYY-MM-DD`) of a series, the first one included, up to and including `until`.
 * Monthly keeps the first day of the month and falls back to the last day of shorter months
 * (31 Jan, 28 Feb, 31 Mar); each date is counted from the first one, so the day never drifts.
 */
export function occurrenceDates(first: string, repeat: Repeat, until: string) {
  const dates: string[] = [];
  const [year, month, day] = first.split("-").map(Number);
  for (let index = 0; index < maxOccurrences; index++) {
    let date: string;
    if (repeat === "monthly") {
      const months = month! - 1 + index;
      const y = year! + Math.floor(months / 12);
      const m = (months % 12) + 1;
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      date = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(day!, last)).padStart(2, "0")}`;
    } else {
      date = addDays(first, index * (repeat === "weekly" ? 7 : 14));
    }
    if (date > until) break;
    dates.push(date);
  }
  return dates;
}
