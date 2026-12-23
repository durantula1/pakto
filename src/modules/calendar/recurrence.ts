import { addDays, weekday } from "@/lib/sofia-time";

export type RepeatUnit = "days" | "weeks" | "months";

export const repeatChoices: { value: "none" | RepeatUnit; label: string }[] = [
  { value: "none", label: "Не се повтаря" },
  { value: "days", label: "На всеки няколко дни" },
  { value: "weeks", label: "На всеки няколко седмици" },
  { value: "months", label: "На всеки няколко месеца" },
];

export const weekdayLabels = ["пн", "вт", "ср", "чт", "пт", "сб", "нд"];

/** Only these kinds repeat: hearings and deadlines come from the court and are dated one by one. */
export const repeatingKinds = ["meeting", "task", "other"];

/** A series never has more occurrences than this, so one slip cannot fill the calendar. */
export const maxOccurrences = 60;

export type Rule = {
  unit: RepeatUnit;
  /** Every `interval` days, weeks or months. */
  interval: number;
  /** For weeks: days of the week, 0 = Monday … 6 = Sunday; empty = the weekday of the first date. */
  weekdays: number[];
};

/**
 * Sofia dates (`YYYY-MM-DD`) of a series, the first one included, up to and including `until`.
 * Months keep the day of the first date and fall back to the last day of shorter months
 * (31 Jan, 28 Feb, 31 Mar); each date is counted from the first one, so the day never drifts.
 * `truncated` is true when `until` is further away than `maxOccurrences` reaches.
 */
export function occurrenceDates(first: string, rule: Rule, until: string) {
  const dates: string[] = [];
  let truncated = false;
  const push = (date: string) => {
    if (date < first) return true;
    if (date > until) return false;
    if (dates.length >= maxOccurrences) {
      truncated = true;
      return false;
    }
    dates.push(date);
    return true;
  };
  const [year, month, day] = first.split("-").map(Number);
  const days = rule.weekdays.length
    ? [...new Set(rule.weekdays)].sort((a, b) => a - b)
    : [weekday(first)];
  const monday = addDays(first, -weekday(first));
  // Far more steps than the cap needs: a rule that never reaches `until` still ends.
  for (let index = 0; index < 400; index++) {
    if (rule.unit === "days") {
      if (!push(addDays(first, index * rule.interval))) break;
    } else if (rule.unit === "weeks") {
      const base = addDays(monday, index * 7 * rule.interval);
      if (base > until) break;
      let go = true;
      for (const offset of days) go = push(addDays(base, offset)) && go;
      if (!go) break;
    } else {
      const months = month! - 1 + index * rule.interval;
      const y = year! + Math.floor(months / 12);
      const m = (months % 12) + 1;
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const date = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(day!, last)).padStart(2, "0")}`;
      if (!push(date)) break;
    }
  }
  return { dates, truncated };
}
