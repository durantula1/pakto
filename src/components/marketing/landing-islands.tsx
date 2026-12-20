"use client";

import { useEffect, useState } from "react";

import { applyAuthHint, verifyAuthHint } from "@/lib/auth/session-hint";

/*
 * The interactive parts of the landing page. The page itself (landing.tsx) is a Server Component, so
 * only these islands ship and hydrate as JavaScript; everything else is plain HTML.
 */

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Page-wide behaviour that works on the server-rendered HTML: the auth hint, reveal on scroll (`.rv`)
 * and the scroll progress of `[data-progress]` sections. Renders nothing.
 */
export function LandingEffects() {
  useEffect(() => {
    // The root layout's inline script runs once per page load; after a client navigation to "/"
    // (say, after signing in) the auth hint is refreshed here.
    applyAuthHint();
    verifyAuthHint();

    const root = document.querySelector<HTMLElement>("main.ys");
    if (!root) return;
    root.classList.add("js");

    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("in");
          reveal.unobserve(entry.target);
        }),
      { threshold: 0.15 },
    );
    root.querySelectorAll(".rv").forEach((node) => reveal.observe(node));

    // Sections with `data-progress` get `--p` from 0 to 1 while they cross the screen (the line in
    // "Как работи" fills with it).
    const tracked = [...root.querySelectorAll<HTMLElement>("[data-progress]")];
    const onScroll = () => {
      for (const node of tracked) {
        const box = node.getBoundingClientRect();
        const p = Math.max(
          0,
          Math.min(1, (innerHeight * 0.75 - box.top) / box.height),
        );
        node.style.setProperty("--p", p.toFixed(3));
      }
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    onScroll();

    return () => {
      reveal.disconnect();
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  return null;
}

type DeckCard = {
  trade: string;
  name: string;
  client: string;
  paid: number;
  step: string;
  detail: string;
  action: string;
  done: string;
};

/* Made-up projects from different trades; each waits for one decision from its client. */
const deck: DeckCard[] = [
  {
    trade: "Ремонт",
    name: "Кухня, ул. Шипка 9",
    client: "Г. Иванов",
    paid: 30,
    step: "Етап 2 · Шкафове и плот",
    detail: "Готово е. Вноска за етапа: 2 542 €",
    action: "Приемам етапа",
    done: "Г. Иванов прие етап 2",
  },
  {
    trade: "Уеб агенция",
    name: "Сайт за Алфа ЕООД",
    client: "Алфа ЕООД",
    paid: 60,
    step: "Промяна № 3 · страница „Цени“",
    detail: "Допълнителна работа: +180 €",
    action: "Одобрявам промяната",
    done: "Алфа ЕООД одобри промяна № 3",
  },
  {
    trade: "Събития",
    name: "Сватба, 14 юни",
    client: "Д. Николов",
    paid: 40,
    step: "Етап 2 · Зала и украса",
    detail: "Готово е. Вноска за етапа: 800 €",
    action: "Приемам етапа",
    done: "Д. Николов прие етап 2",
  },
  {
    trade: "Автосервиз",
    name: "VW Golf · съединител",
    client: "К. Димов",
    paid: 0,
    step: "Оферта · 640 €",
    detail: "Части и труд, срок 3 работни дни",
    action: "Одобрявам офертата",
    done: "К. Димов одобри офертата",
  },
  {
    trade: "Интериор",
    name: "Апартамент, Лозенец",
    client: "М. Петрова",
    paid: 66,
    step: "Етап 3 · Изпълнение",
    detail: "Готово е. Вноска за етапа: 3 690 €",
    action: "Приемам етапа",
    done: "М. Петрова прие етап 3",
  },
];

type Phase = "wait" | "press" | "done" | "out";

/**
 * Hero: a pile of projects from different trades. The client accepts the top one, it turns green,
 * flies to the back and the next project comes up. With reduced motion the pile stands still.
 */
export function HeroDeck() {
  const [head, setHead] = useState(0);
  const [phase, setPhase] = useState<Phase>("wait");
  const [feed, setFeed] = useState<{ id: number; text: string }[]>([]);

  useEffect(() => {
    if (reducedMotion()) return;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) =>
      timers.push(window.setTimeout(fn, ms));
    let current = 0;
    let count = 0;
    const cycle = () => {
      at(1400, () => setPhase("press"));
      at(1900, () => {
        setPhase("done");
        const text = deck[current].done;
        count += 1;
        const id = count;
        setFeed((items) => [{ id, text }, ...items].slice(0, 3));
      });
      at(4200, () => setPhase("out"));
      at(5000, () => {
        current = (current + 1) % deck.length;
        setHead(current);
        setPhase("wait");
        cycle();
      });
    };
    cycle();
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div className="deck" aria-hidden="true">
      {deck.map((card, index) => {
        const pos = (index - head + deck.length) % deck.length;
        const top = pos === 0;
        const state = top ? phase : "wait";
        const paid =
          top && (phase === "done" || phase === "out")
            ? Math.min(100, card.paid + 30)
            : card.paid;
        return (
          <article
            key={card.name}
            className={`dk${top && phase === "out" ? " out" : ""}${state === "done" || (top && phase === "out") ? " ok" : ""}`}
            data-pos={pos}
          >
            <div className="dk-h lbl">
              <span>{card.trade}</span>
              <span>{card.client}</span>
            </div>
            <b className="dk-n">{card.name}</b>
            <div className="dk-p">
              <span className="lbl">Платено {paid}%</span>
              <span className="dk-m">
                <i style={{ width: `${paid}%` }} />
              </span>
            </div>
            <div className="dk-a">
              <span className="lbl">Чака клиента</span>
              <b>{card.step}</b>
              <span>{card.detail}</span>
              <span className={`dk-b${state === "press" ? " press" : ""}`}>
                {card.action}
              </span>
            </div>
            <div className="dk-ok">
              <span className="dk-ck">✓</span>
              <b>{card.done}</b>
              <span className="mono">току-що · с код от имейла</span>
            </div>
          </article>
        );
      })}
      <div className="dk-feed mono">
        {feed.map((item) => (
          <span key={item.id}>{item.text}</span>
        ))}
      </div>
    </div>
  );
}
