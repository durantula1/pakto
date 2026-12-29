"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

import {
  lawFeatureCount,
  lawFeatures,
  type LawFeatureGroupId,
} from "@/components/marketing/law-features";
import { cn } from "@/lib/utils";

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "blue" | "sum";
}) {
  return (
    <div className={cn("lf-row", tone)}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

function Topic({ title, count }: { title: string; count: number }) {
  return (
    <span>
      {title}
      <small aria-hidden="true">{count} функции</small>
    </span>
  );
}

/** From the day the decision is served (18.12.2026, a Friday) to the last day, past the New Year holidays. */
const days: { day: number | null; kind: string }[] = [
  ...Array.from({ length: 4 }, () => ({ day: null, kind: "off" })),
  { day: 18, kind: "start" },
  ...Array.from({ length: 13 }, (_, index) => ({
    day: 19 + index,
    kind: "in",
  })),
  ...[1, 2, 3].map((day) => ({ day, kind: "off" })),
  { day: 4, kind: "end" },
  ...Array.from({ length: 6 }, () => ({ day: null, kind: "off" })),
];

/** One real screen per topic, in miniature. */
const screens: Record<
  LawFeatureGroupId,
  { title: string; note: string; body: ReactNode }
> = {
  cases: {
    title: "гр. д. 1482/2026",
    note: "СРС",
    body: (
      <>
        <Row label="Дело в ЕПЕП" value="Намерено" tone="ok" />
        <Row label="Заседания" value="2" />
        <Row label="Актове" value="3" />
      </>
    ),
  },
  deadlines: {
    title: "Решение № 412",
    note: "връчено 18.12",
    body: (
      <>
        <div className="lf-days">
          {days.map(({ day, kind }, index) => (
            <i key={index} className={kind}>
              {day}
            </i>
          ))}
        </div>
        <Row label="Въззивна жалба" value="2 седмици" />
        <Row label="Последен ден" value="04.01.2027" tone="blue" />
      </>
    ),
  },
  client: {
    title: "Вашето дело",
    note: "личен линк",
    body: (
      <>
        <Row label="Следващо заседание" value="14 януари, 10:30" />
        <Row label="Представителство" value="1 800 €" />
        <span className="lf-go">Потвърждавам хонорара</span>
      </>
    ),
  },
  documents: {
    title: "Документи",
    note: "24 файла",
    body: (
      <>
        <Row label="Искове и жалби" value="6" />
        <Row label="Протоколи" value="4" />
        <Row label="Доказателства" value="11" />
        <Row label="От клиента" value="3" />
      </>
    ),
  },
  fees: {
    title: "Списък на разноските",
    note: "чл. 80 ГПК",
    body: (
      <>
        <Row label="Държавна такса" value="240 €" />
        <Row label="Депозит за вещо лице" value="300 €" />
        <Row label="Адвокатски хонорар" value="1 800 €" />
        <Row label="Общо" value="2 340 €" tone="sum" />
      </>
    ),
  },
  security: {
    title: "Кой е отварял делото",
    note: "днес",
    body: (
      <>
        <Row label="адв. Стоянова, Искова молба.pdf" value="09:12" />
        <Row label="адв. Колев, делото" value="10:40" />
        <Row label="Клиентът, Протокол.pdf" value="11:05" />
      </>
    ),
  },
};

/**
 * Every feature for law firms on /advokati („Папката“, chosen by Mitko 29.12.2026): the topics on the left,
 * the chosen one open on the right. On a phone each topic opens in place. All panels are in the HTML, so
 * search engines read them all.
 */
export function LawFolder() {
  const [active, setActive] = useState(0);
  // Only a phone can close the open topic; the desktop always shows one.
  const [closed, setClosed] = useState(false);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = lawFeatures.length - 1;
    const next = {
      ArrowDown: active === last ? 0 : active + 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    document.getElementById(`lf-tab-${lawFeatures[next]!.id}`)?.focus();
  }

  function toggle(index: number, button: HTMLButtonElement) {
    flushSync(() => {
      setClosed(index === active && !closed);
      setActive(index);
    });
    // The topic above just closed: keep the tapped one in sight, below the sticky header.
    const header = 4.5 * parseFloat(getComputedStyle(document.body).fontSize);
    const top = button.getBoundingClientRect().top;
    if (top < header)
      window.scrollBy({ top: top - header, behavior: "instant" });
  }

  return (
    <section id="vazmozhnosti" className="sec">
      <div className="law-head pad">
        <h2>Всичко за делото, на едно място.</h2>
        <p>
          {lawFeatureCount} функции, които работят днес. Натиснете тема, за да
          видите какво прави Pakto в нея.
        </p>
      </div>
      <div className="lf">
        <div
          className="lf-tabs"
          role="tablist"
          aria-orientation="vertical"
          aria-label="Функции по теми"
        >
          {lawFeatures.map((group, index) => (
            <button
              key={group.id}
              type="button"
              role="tab"
              id={`lf-tab-${group.id}`}
              aria-controls={`lf-${group.id}`}
              aria-selected={index === active}
              tabIndex={index === active ? 0 : -1}
              onClick={() => {
                setActive(index);
                setClosed(false);
              }}
              onKeyDown={onKeyDown}
            >
              <Topic title={group.title} count={group.items.length} />
              <i aria-hidden="true">
                <ArrowRight />
              </i>
            </button>
          ))}
        </div>
        <div className={cn("lf-panes", closed && "closed")}>
          {lawFeatures.map((group, index) => {
            const screen = screens[group.id];
            return (
              <div key={group.id} className="lf-topic">
                <button
                  type="button"
                  className="lf-open"
                  aria-expanded={index === active && !closed}
                  aria-controls={`lf-${group.id}`}
                  onClick={(event) => toggle(index, event.currentTarget)}
                >
                  <Topic title={group.title} count={group.items.length} />
                  <i aria-hidden="true">
                    <Plus />
                  </i>
                </button>
                <div
                  id={`lf-${group.id}`}
                  role="tabpanel"
                  aria-labelledby={`lf-tab-${group.id}`}
                  className={cn("lf-pane", index === active && "on")}
                >
                  <div className="lf-top" aria-hidden="true">
                    <div className="lf-screen">
                      <div className="lf-bar">
                        <b>{screen.title}</b>
                        <span>{screen.note}</span>
                      </div>
                      {screen.body}
                    </div>
                  </div>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.title}>
                        <h3>{item.title}</h3>
                        <p>{item.text}</p>
                        {item.href ? (
                          <Link href={item.href}>
                            Пробвайте без регистрация
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
