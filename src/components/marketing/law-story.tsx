"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { mountStory, type Story } from "./scroll-story";

/*
 * The hero of /advokati: the same story as on the home page (scroll-story.ts), told by the last day of a
 * term. It goes from the reminder to the calendar and the case, and ends as one tile of the scales. The case
 * is made up; the term is real: served on 12.11.2026, one month, and 12.12.2026 is a Saturday.
 */

const DAYS = 32;

const picture: Omit<Story, "time"> = {
  mark: "14",
  // The scales: a pillar, a beam, cords, two pans and a base.
  picture: (c, w, h) => {
    const unit = 8;
    const x = (part: number) => part * w;
    const y = (part: number) => part * h;
    c.beginPath();
    c.arc(x(0.5), y(0.075), unit * 2.1, 0, 7);
    c.fill();
    c.fillRect(x(0.5) - unit * 1.5, y(0.08), unit * 3, y(0.86));
    c.fillRect(x(0.17), Math.round(y(0.15) / unit) * unit, x(0.66), unit * 2);
    c.lineWidth = unit * 1.25;
    for (const pan of [0.19, 0.81]) {
      c.beginPath();
      c.moveTo(x(pan - 0.165), y(0.6));
      c.lineTo(x(pan), y(0.17));
      c.lineTo(x(pan + 0.165), y(0.6));
      c.stroke();
      c.beginPath();
      c.ellipse(x(pan), y(0.59), x(0.19), y(0.15), 0, 0, Math.PI);
      c.fill();
    }
    c.fillRect(x(0.36), h - unit * 4, x(0.28), unit * 2);
    c.fillRect(x(0.27), h - unit * 2, x(0.46), unit * 2);
  },
  home: [0.5, 0.45],
  names: [
    "гр.д. 1482/2026",
    "т.д. 88/2026",
    "адм.д. 57/2026",
    "гр.д. 310/2026",
    "н.о.х.д. 204/2026",
    "ч.гр.д. 951/2026",
    "изп.д. 730/2026",
  ],
  amount: (k) => `${(k % 27) + 1}.${["09", "10", "11", "12"][k % 4]}`,
  size: (w, h, phone) => {
    const [cols, rows] = phone ? [35, 31] : [43, 36];
    const width = phone ? w * 0.92 : Math.min(w * 0.54, h * 1.02);
    return { cols, rows, w: width, h: (width * rows) / cols };
  },
  flags: () => [
    { at: [0.19, 0.74], color: "#c2371f", label: "below" },
    { at: [0.8, 0.14], color: "#d07a00", label: "above" },
    { at: [0.5, 1], color: "#0b7a42", label: "below" },
  ],
};

/** What happens until the last day: text while it is ahead, day, text once it is done. */
const steps = [
  ["Имейл седмица преди", "7 декември", 25, "изпратен"],
  ["Имейл един ден преди", "13 декември", 31, "изпратен"],
  ["Последен ден", "14 декември", DAYS, "подаден"],
] as const;
/** Name, where it comes from, and the day it appears in the case. */
const files = [
  ["Искова молба.pdf", "от кантората", 0],
  ["Договор за наем.pdf", "от клиента", 8],
  ["Отговор.docx", "от кантората", 22],
] as const;

function runDays(root: HTMLElement, q: number, shown: number) {
  const all = (name: string) =>
    root.querySelectorAll<HTMLElement>(`[data-day="${name}"]`);
  const one = (name: string) => all(name)[0];
  const day = Math.round(q * DAYS);
  const tag = one("tag");
  one("line").style.transform = `scaleX(${q})`;
  tag.style.transform = `translateX(${q * (tag.parentElement!.clientWidth - tag.offsetWidth)}px)`;
  if (day === shown) return day;
  const left = DAYS - day;
  tag.textContent = day <= 18 ? `${12 + day} ноември` : `${day - 18} декември`;
  one("far").textContent = left === 1 ? "1 ден" : `${left} дни`;
  one("news").textContent =
    left > 1
      ? `Остават ${left} дни`
      : left
        ? "Остава 1 ден"
        : "Отговорът е подаден";
  all("step").forEach((node, i) => {
    const [, date, at, done] = steps[i];
    node.textContent = day >= at ? done : date;
    node.style.color = day >= at ? "var(--ok)" : "var(--g)";
  });
  all("file").forEach((node, i) => {
    node.style.opacity = day >= files[i][2] ? "1" : "0";
  });
  one("fee").textContent =
    day >= 5 ? "потвърден на 17\u00a0ноември" : "чака потвърждение";
  return day;
}

/** December 2026 starts on a Tuesday. */
const notes: Record<number, [string, string]> = {
  7: ["st-mail", "имейл"],
  12: ["st-off", "почивен"],
  13: ["st-mail", "имейл"],
};

export function LawStory({
  start,
  finish,
}: {
  /** The sign-up buttons on the first screen and after the last scene. */
  start: ReactNode;
  finish: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    let shown = -1;
    const mounted = mountStory(node, {
      ...picture,
      time: (q) => (shown = runDays(node, q, shown)),
    });
    return () => mounted.destroy();
  }, []);

  return (
    <header ref={root} className="story story-law">
      <div className="st-stage">
        <section className="st-scene st-s1">
          <div
            className="st-ly st-far st-f1"
            data-scene="1"
            data-speed=".35"
            aria-hidden="true"
          >
            срок
          </div>
          <div className="st-ly st-txt st-t1" data-scene="1" data-speed=".8">
            <h2>Срокът се изчислява сам.</h2>
            <p>
              Въвеждате кога е връчено и какъв е срокът. Ако последният ден е
              почивен, Pakto го мести на първия работен.
            </p>
          </div>
          <div className="st-ly st-sheet" data-scene="1" data-speed="1.05">
            <div className="st-top">
              <b>Декември 2026</b>
              <span>гр.д. 1482/2026, СРС</span>
            </div>
            <div className="st-cal" aria-hidden="true">
              {["пн", "вт", "ср", "чт", "пт", "сб", "нд"].map((name) => (
                <b key={name}>{name}</b>
              ))}
              <span />
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) =>
                day === 14 ? (
                  <div key={day} className="st-slot" data-slot="1" />
                ) : (
                  <span key={day} className={notes[day]?.[0]}>
                    {day}
                    {notes[day] ? <small>{notes[day][1]}</small> : null}
                  </span>
                ),
              )}
            </div>
          </div>
          <div
            className="st-ly st-near st-said st-n1"
            data-scene="1"
            data-speed="1.75"
          >
            Връчено на 12{"\u00a0"}ноември
          </div>
          <div
            className="st-ly st-near st-note st-n2"
            data-scene="1"
            data-speed="2.3"
          >
            12.12 е събота
          </div>
        </section>

        <section className="st-scene st-s2">
          <div
            className="st-ly st-far st-f2 num"
            data-scene="2"
            data-speed=".3"
            data-day="far"
            aria-hidden="true"
          />
          <div className="st-ly st-txt st-t2" data-scene="2" data-speed=".75">
            <h2>Цялото дело е пред Вас.</h2>
          </div>
          <div className="st-ly st-card st-k0" data-scene="2" data-speed="1">
            <div className="st-slot" data-slot="2" />
            <p data-day="news" />
          </div>
          <div className="st-ly st-card st-k1" data-scene="2" data-speed="1.35">
            <h3>Отговор на исковата молба</h3>
            <ul>
              {steps.map(([name]) => (
                <li key={name}>
                  <div>
                    <span>{name}</span>
                    <span data-day="step" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="st-ly st-card st-k2" data-scene="2" data-speed="1.9">
            <h3>Хонорар</h3>
            <b className="num">1 800 €</b>
            <p data-day="fee" />
          </div>
          <div className="st-ly st-card st-k3" data-scene="2" data-speed="2.5">
            <h3>Документи</h3>
            <ul>
              {files.map(([name, from]) => (
                <li key={name} data-day="file">
                  <span>{name}</span>
                  <span>{from}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="st-ly st-days" data-scene="2" data-speed="1">
            <div className="st-track">
              <i data-day="line" />
              <b className="num" data-day="tag" />
            </div>
            <div>
              <span>Връчено 12 ноември</span>
              <span>Срок 14 декември</span>
            </div>
          </div>
        </section>

        <section className="st-scene st-s3">
          <canvas aria-hidden="true" />
          <p className="st-flag st-late" data-flag="0">
            т.д. 88/2026: срокът е утре
          </p>
          <p className="st-flag st-warn" data-flag="1">
            гр.д. 310/2026: чака клиента
          </p>
          <p className="st-flag st-ok" data-flag="2">
            адм.д. 57/2026: хонорар потвърден
          </p>
          <div className="st-ly st-txt st-t3" data-scene="3" data-speed="1.5">
            <h2>Всички дела на кантората са на едно място.</h2>
            {finish}
          </div>
        </section>

        <section className="st-scene st-s0 on">
          <div className="st-fill" />
          <div className="st-mark" aria-hidden="true">
            14
          </div>
          <div className="st-ly st-t0" data-scene="0" data-speed=".55">
            <h1>Дръжте всяко дело под контрол.</h1>
            <p className="st-lead">
              Дела, заседания, срокове, документи и хонорари на едно място.
              Pakto Ви напомня за всеки срок по имейл, а клиентът вижда делото
              си от личен линк.
            </p>
            {start}
          </div>
          <div className="st-ly st-board" data-scene="0" data-speed=".95">
            <div className="st-top">
              <b>Дела</b>
              <span>Стоянова и партньори</span>
            </div>
            <ul>
              <li>
                <b>гр.д. 1482/2026, СРС</b>
                <span>Отговор на исковата молба</span>
                <em className="st-wait">срок 14 декември</em>
              </li>
              <li>
                <b>т.д. 88/2026, СГС</b>
                <span>Въззивна жалба</span>
                <em className="st-late">срокът е утре</em>
              </li>
              <li>
                <b>адм.д. 57/2026, АССГ</b>
                <span>Заседание в 10:30, зала 12</span>
                <em className="st-ok">хонорар потвърден</em>
              </li>
              <li>
                <b>гр.д. 310/2026, СРС</b>
                <span>Пълномощно и договор</span>
                <em className="st-warn">чака клиента</em>
              </li>
            </ul>
          </div>
          <div className="st-ly st-client" data-scene="0" data-speed="1.7">
            <p>Имейл от Pakto, 07:30</p>
            <b>Отговор на исковата молба</b>
            <strong>декември</strong>
            <div className="st-cell" data-slot="0">
              14
            </div>
            <small>Остава една седмица</small>
          </div>
        </section>
      </div>
    </header>
  );
}
