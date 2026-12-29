/**
 * Procedural deadlines the Bulgarian way (чл. 60 ГПК, чл. 183 НПК, чл. 59 АПК via ГПК): the day of
 * service is not counted; a period in weeks or months ends on the same weekday or date (or the last day
 * of a shorter month); a last day that is not a working day moves to the next working day.
 * Holidays follow the Labour Code (чл. 154 КТ), with Orthodox Easter and the weekday that replaces a
 * holiday falling on a weekend. One-off working Saturdays and extra days off decreed by the government
 * are not known here, so the result says to check them.
 */

export type DeadlineUnit = "days" | "weeks" | "months";

export type DeadlineTemplate = { id: string; label: string; amount: number; unit: DeadlineUnit; basis: string; group: string; /** What the period is counted from, when it is not the service. */ start?: string };

export const deadlineTemplates: DeadlineTemplate[] = [
  { id: "answer", group: "Граждански (ГПК)", label: "Отговор на исковата молба", amount: 1, unit: "months", basis: "чл. 131 ГПК" },
  { id: "appeal", group: "Граждански (ГПК)", label: "Въззивна жалба срещу решение", amount: 2, unit: "weeks", basis: "чл. 259 ГПК" },
  { id: "appeal-answer", group: "Граждански (ГПК)", label: "Отговор на въззивна жалба", amount: 2, unit: "weeks", basis: "чл. 263 ГПК" },
  { id: "private", group: "Граждански (ГПК)", label: "Частна жалба срещу определение", amount: 1, unit: "weeks", basis: "чл. 275 ГПК" },
  { id: "cassation", group: "Граждански (ГПК)", label: "Касационна жалба", amount: 1, unit: "months", basis: "чл. 283 ГПК" },
  { id: "cassation-answer", group: "Граждански (ГПК)", label: "Отговор на касационна жалба", amount: 1, unit: "months", basis: "чл. 287 ГПК" },
  { id: "order-objection", group: "Граждански (ГПК)", label: "Възражение срещу заповед за изпълнение", amount: 1, unit: "months", basis: "чл. 414 ГПК" },
  { id: "irregularities", group: "Граждански (ГПК)", label: "Отстраняване на нередовности", amount: 1, unit: "weeks", basis: "чл. 129 ГПК" },
  { id: "apk-appeal", group: "Административни (АПК)", label: "Жалба срещу административен акт", amount: 14, unit: "days", basis: "чл. 149 АПК" },
  { id: "apk-cassation", group: "Административни (АПК)", label: "Касационна жалба", amount: 14, unit: "days", basis: "чл. 211 АПК" },
  { id: "npk-appeal", group: "Наказателни (НПК)", label: "Въззивна жалба или протест срещу присъда", amount: 15, unit: "days", basis: "чл. 319 НПК", start: "Обявена на" },
  { id: "npk-private", group: "Наказателни (НПК)", label: "Частна жалба срещу определение", amount: 7, unit: "days", basis: "чл. 342 НПК", start: "Постановено или връчено на" },
  { id: "npk-cassation", group: "Наказателни (НПК)", label: "Касационна жалба", amount: 15, unit: "days", basis: "чл. 350 НПК", start: "Обявено или съобщено на" },
];

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shift(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function dayOfWeek(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Orthodox Easter Sunday (Julian computus, shifted 13 days to the Gregorian calendar; valid 1900–2099). */
export function orthodoxEaster(year: number) {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  return shift(iso(year, month, day), 13);
}

const fixed: [number, number, string][] = [
  [1, 1, "Нова година"], [3, 3, "Освобождението на България"], [5, 1, "Ден на труда"], [5, 6, "Гергьовден"],
  [5, 24, "Ден на писмеността"], [9, 6, "Съединението"], [9, 22, "Независимостта"],
  [12, 24, "Бъдни вечер"], [12, 25, "Коледа"], [12, 26, "Коледа"],
];

const cache = new Map<number, Map<string, string>>();

/** Official days off of a year: date → name. */
export function holidays(year: number) {
  const known = cache.get(year);
  if (known) return known;
  const days = new Map<string, string>();
  for (const [month, day, name] of fixed) days.set(iso(year, month, day), name);
  // A fixed holiday on Saturday or Sunday gives the next free working day off (Christmas counts its three days together).
  for (const [month, day, name] of fixed) {
    const date = iso(year, month, day);
    const weekday = dayOfWeek(date);
    if (weekday !== 0 && weekday !== 6) continue;
    let next = shift(date, 1);
    while (dayOfWeek(next) === 0 || dayOfWeek(next) === 6 || days.has(next)) next = shift(next, 1);
    days.set(next, `${name} (почивен ден)`);
  }
  const easter = orthodoxEaster(year);
  days.set(shift(easter, -2), "Велики петък");
  days.set(shift(easter, -1), "Велика събота");
  days.set(easter, "Великден");
  days.set(shift(easter, 1), "Великден");
  cache.set(year, days);
  return days;
}

export function nonWorkingReason(date: string) {
  const weekday = dayOfWeek(date);
  const holiday = holidays(Number(date.slice(0, 4))).get(date);
  if (holiday) return holiday;
  if (weekday === 6) return "събота";
  if (weekday === 0) return "неделя";
  return null;
}

export type DeadlineResult = { nominal: string; due: string; moved: { date: string; reason: string }[] };

/** The last day to act, from the day of service (`from`). */
export function computeDeadline(from: string, amount: number, unit: DeadlineUnit): DeadlineResult {
  let nominal: string;
  if (unit === "days") nominal = shift(from, amount);
  else if (unit === "weeks") nominal = shift(from, amount * 7);
  else {
    const [year, month, day] = from.split("-").map(Number) as [number, number, number];
    const total = month - 1 + amount;
    const targetYear = year + Math.floor(total / 12);
    const targetMonth = (total % 12) + 1;
    const last = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    nominal = iso(targetYear, targetMonth, Math.min(day, last));
  }
  const moved: DeadlineResult["moved"] = [];
  let due = nominal;
  for (let reason = nonWorkingReason(due); reason; reason = nonWorkingReason(due)) {
    moved.push({ date: due, reason });
    due = shift(due, 1);
  }
  return { nominal, due, moved };
}

/** "15 дни", "1 месец", "2 седмици". */
export function periodLabel(amount: number, unit: DeadlineUnit) {
  if (unit === "months") return `${amount} ${amount === 1 ? "месец" : "месеца"}`;
  if (unit === "weeks") return `${amount} ${amount === 1 ? "седмица" : "седмици"}`;
  return `${amount} ${amount === 1 ? "ден" : "дни"}`;
}

/**
 * The day an electronic court message counts as served (чл. 41а, ал. 1 ГПК): the day it was downloaded, if within
 * 7 days of sending; otherwise the first day after the 7 days. When the 7th day is not a working one, some courts
 * read the 7 days as ending on the next working day: the earlier, safe date is used and `unsure` names the day.
 */
export function electronicService(sent: string, opened: string | null) {
  const last = shift(sent, 7);
  if (opened && opened >= sent && opened <= last)
    return { served: opened, how: "opened" as const, unsure: null };
  return {
    served: shift(sent, 8),
    how: "deemed" as const,
    unsure: nonWorkingReason(last) ? { date: last, reason: nonWorkingReason(last)! } : null,
  };
}
