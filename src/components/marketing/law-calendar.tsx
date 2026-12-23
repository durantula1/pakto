"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";

import {
  computeDeadline,
  deadlineTemplates,
  nonWorkingReason,
} from "@/lib/legal-deadlines";

/*
 * "Pakto брои дните вместо Вас.": the days of a term in one line, counted by the calculator the app itself
 * uses, so weekends and holidays are real. It plays when the section is seen and after every choice; it does
 * not depend on the scroll (the hero above already has a scroll effect).
 */

const kinds = [
  ["answer", "Искова молба", "отговор, 1 месец"],
  ["appeal", "Решение", "жалба, 2 седмици"],
  ["npk-appeal", "Присъда", "жалба, 15 дни"],
  ["private", "Определение", "частна жалба, 1 седмица"],
].map(([id, name, term]) => ({
  ...deadlineTemplates.find((template) => template.id === id)!,
  name,
  term,
}));

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Sofia" }).format(
    new Date(),
  );
/** The page is static, so until the browser knows today's date it shows the example of the hero. */
const EXAMPLE = "2026-11-12";
const never = () => () => {};

const DAY = 86_400_000;
const add = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const short = (date: string) => `${date.slice(8)}.${date.slice(5, 7)}`;
const say = (date: string, part: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("bg-BG", { ...part, timeZone: "UTC" }).format(
    new Date(date),
  );
const long = (date: string) => say(date, { day: "numeric", month: "long" });

export function LawCalendar() {
  const now = useSyncExternalStore(never, today, () => EXAMPLE);
  const [picked, setPicked] = useState(0);
  const [offset, setOffset] = useState(0);
  /** Counts the plays; a new key starts the animation again. */
  const [play, setPlay] = useState(0);
  const [chosen, setChosen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The server renders the final state.
    setWaiting(true);
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        setWaiting(false);
        setPlay((count) => count + 1);
      },
      { threshold: 0.45 },
    );
    seen.observe(node);
    return () => seen.disconnect();
  }, []);

  const change = (update: () => void) => () => {
    update();
    setWaiting(false);
    setChosen(true);
    setPlay((count) => count + 1);
  };

  const kind = kinds[picked];
  const from = add(now, offset);
  const { nominal, due, moved } = computeDeadline(from, kind.amount, kind.unit);
  const length = Math.round((Date.parse(due) - Date.parse(from)) / DAY);
  const time = Math.min(2600, 500 + length * 70);
  const why = moved.length
    ? `Срокът изтича на ${long(nominal)}, но ${
        moved.length > 1
          ? "това е почивен ден"
          : `това е ${moved[0].reason.replace(" (почивен ден)", "")}`
      }. Затова се мести на ${long(due)}.`
    : `${long(due)} е работен ден и срокът не се мести. Денят на връчване не се брои.`;

  return (
    <section
      ref={ref}
      id="dni"
      className="law-days pad"
      data-wait={waiting ? "" : undefined}
      data-play={play ? "" : undefined}
      style={{ "--time": `${time}ms` } as CSSProperties}
    >
      <div className="law-days-top">
        <h2>Pakto брои дните вместо Вас.</h2>
        <p>
          Избирате какво е връчено и кога. Последният ден излиза веднага, а ако
          е почивен, се мести на първия работен.
        </p>
      </div>
      <div className="law-days-pick">
        <div role="group" aria-label="Вид срок" className="law-days-kinds">
          {kinds.map(({ id, name, term }, index) => (
            <button
              key={id}
              type="button"
              aria-pressed={index === picked}
              onClick={change(() => setPicked(index))}
            >
              {name}
              <small>{term}</small>
            </button>
          ))}
        </div>
        <div className="law-days-from">
          <span>
            Връчено{" "}
            <b>
              {offset === 0 && now !== EXAMPLE
                ? `днес, ${short(from)}`
                : long(from)}
            </b>
          </span>
          <button
            type="button"
            aria-label="Един ден по-рано"
            onClick={change(() => setOffset(offset - 1))}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Един ден по-късно"
            onClick={change(() => setOffset(offset + 1))}
          >
            +
          </button>
        </div>
      </div>
      <div key={`line-${play}`} className="law-days-line" aria-hidden="true">
        {Array.from({ length: length + 1 }, (_, i) => {
          const date = add(from, i);
          const last = i === length;
          const week = i > 0 && i === length - 7;
          const eve = i > 0 && i === length - 1;
          const off = moved.some((day) => day.date === date);
          const look = last
            ? "last"
            : off
              ? "off"
              : week || eve
                ? "mail"
                : nonWorkingReason(date)
                  ? "rest"
                  : undefined;
          // The count starts slowly and speeds up.
          const delay = (1 - Math.pow(1 - i / (length + 1), 1 / 1.7)) * time;
          return (
            <i
              key={date}
              data-look={look}
              style={{ "--d": `${Math.round(delay)}ms` } as CSSProperties}
            >
              {Number(date.slice(8))}
              {week ? (
                <span className="law-days-mail week">
                  Имейл, 1 седмица<span> преди</span>
                </span>
              ) : null}
              {eve ? (
                <span className="law-days-mail">Имейл, 1 ден преди</span>
              ) : null}
            </i>
          );
        })}
      </div>
      <div key={`due-${play}`} className="law-days-due">
        <p>
          <b>{long(due)}</b>
          <span>{say(due, { weekday: "long" })}, последен ден</span>
        </p>
        <p>{why}</p>
      </div>
      <p className="sr-only" aria-live="polite">
        {chosen ? `Последен ден: ${long(due)}` : ""}
      </p>
    </section>
  );
}
