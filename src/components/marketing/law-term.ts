import { computeDeadline, nonWorkingReason } from "@/lib/legal-deadlines";

/*
 * The example term on /advokati: it starts today and runs 15 days (жалба срещу присъда, чл. 319 НПК).
 * The dates come from the same calculator the app uses, so weekends and holidays are real.
 */

const LENGTH = 15;

export type Leaf = {
  day: number;
  month: string;
  weekday: string;
  rest: boolean;
  note?: string;
  mark?: "mail" | "last";
};

export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Sofia" }).format(
    new Date(),
  );

const DAY = 86_400_000;
const add = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const short = (date: string) => `${date.slice(8)}.${date.slice(5, 7)}`;
const name = (date: string, part: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("bg-BG", { ...part, timeZone: "UTC" }).format(
    new Date(date),
  );

export function lawTerm(start: string) {
  const { due, moved } = computeDeadline(start, LENGTH, "days");
  const end = LENGTH + moved.length;
  const leaves = Array.from({ length: LENGTH + 1 }, (_, i): Leaf => {
    const date = add(start, i);
    const mail = i === end - 7 || i === end - 1;
    const last = i === LENGTH;
    return {
      day: Number(date.slice(8)),
      month: name(date, { month: "long" }),
      weekday: name(date, { weekday: "long" }),
      rest: nonWorkingReason(date) !== null,
      mark: last ? "last" : mail ? "mail" : undefined,
      note: last
        ? moved.length
          ? "Почивен ден"
          : "Последен ден"
        : i === 0
          ? "Днес, присъда"
          : i === end - 7
            ? "Имейл, 1 седмица преди"
            : mail
              ? "Имейл, 1 ден преди"
              : undefined,
    };
  });
  /** What the list beside the calendar says, and on which day. */
  const steps: { at: number; date: string; text: string }[] = [
    {
      at: 0,
      date: short(start),
      text: "Днес, присъда. Срокът за жалба е 15 дни.",
    },
    {
      at: end - 7,
      date: short(add(start, end - 7)),
      text: "Имейл до отговорника, 1 седмица преди.",
    },
    ...(moved.length
      ? [
          {
            at: LENGTH,
            date: short(add(start, LENGTH)),
            text: `Почивен ден. Срокът се мести на ${short(due)}, а вторият имейл идва ден преди това.`,
          },
        ]
      : [
          {
            at: end - 1,
            date: short(add(start, end - 1)),
            text: "Втори имейл, 1 ден преди.",
          },
          {
            at: LENGTH,
            date: short(due),
            text: "Последният ден за жалбата.",
          },
        ]),
  ];
  return { leaves, steps };
}
