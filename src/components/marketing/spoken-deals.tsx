"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/*
 * "Устните уговорки ти струват пари.": without Pakto the words of three agreements fall apart and leave a
 * loss; with Pakto the same words stand as lines of a bill. It plays once, by itself, when the section is
 * seen (no scroll effect: the hero above already has one); then the visitor switches between the two.
 * Without JavaScript or with reduced motion it shows the "С Pakto" side.
 */

/** What was said, what is left of it, what Pakto has on record, and the price. Made up. */
const deals = [
  [
    "Сложи и осветление, после ще се разберем.",
    "Сложено е. Никой не го е платил.",
    "Осветление под шкафовете, одобрено на 12 ноември",
    "540 €",
  ],
  [
    "Ще бъдем двайсет души повече.",
    "„Мислех, че влиза в цената.“",
    "Още 20 гости, одобрено на 14 ноември",
    "800 €",
  ],
  [
    "Направи го и на английски.",
    "„Това не беше ли в офертата?“",
    "Версия на английски, одобрено на 19 ноември",
    "900 €",
  ],
] as const;

/** Where every letter flies: the same on the server and in the browser. */
const scattered = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return deals.map(([quote], row) =>
    `„${quote}“`.split(" ").map((word) =>
      [...word].map((letter) => {
        const lost = random() < 0.68;
        return {
          letter,
          style: {
            "--x": `${(random() * 5 + 0.6).toFixed(2)}em`,
            "--y": `${(0.7 - random() * 2.6).toFixed(2)}em`,
            "--r": `${Math.round(random() * 150 - 75)}deg`,
            "--o": lost ? 0 : (0.3 + random() * 0.35).toFixed(2),
            "--d": `${Math.round(row * 800 + random() * 700)}ms`,
          } as CSSProperties,
        };
      }),
    ),
  );
})();

type Side = "said" | "lost" | "kept";

export function SpokenDeals() {
  const [side, setSide] = useState<Side>("kept");
  const ref = useRef<HTMLElement>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const node = ref.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The server renders the final state.
    setSide("said");
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        timers.current = [
          window.setTimeout(() => setSide("lost"), 1900),
          window.setTimeout(() => setSide("kept"), 7600),
        ];
      },
      { threshold: 0.55 },
    );
    seen.observe(node);
    return () => {
      seen.disconnect();
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const choose = (next: Side) => () => {
    timers.current.forEach(clearTimeout);
    setSide(next);
  };
  const kept = side === "kept";

  return (
    <section ref={ref} id="problem" className="said pad" data-side={side}>
      <div className="said-top">
        <h2>Устните уговорки ти струват пари.</h2>
        <div className="said-switch" role="group" aria-label="Сравни">
          <button type="button" aria-pressed={!kept} onClick={choose("lost")}>
            Без Pakto
          </button>
          <button type="button" aria-pressed={kept} onClick={choose("kept")}>
            С Pakto
          </button>
        </div>
      </div>
      <ul>
        {deals.map(([quote, loss, record, price], row) => (
          <li key={quote}>
            <p className="said-quote">
              <span className="sr-only">„{quote}“</span>
              <span aria-hidden="true">
                {scattered[row].map((word, at) => (
                  <span key={at}>
                    <span className="said-word">
                      {word.map(({ letter, style }, i) => (
                        <i key={i} style={style}>
                          {letter}
                        </i>
                      ))}
                    </span>{" "}
                  </span>
                ))}
              </span>
            </p>
            <p className="said-two said-line">
              <span className="said-no">{loss}</span>
              <span className="said-yes">{record}</span>
            </p>
            <b className="said-two num">
              <span className="said-no">−{price}</span>
              <span className="said-yes">+{price}</span>
            </b>
          </li>
        ))}
      </ul>
      <div className="said-sum">
        <p className="said-two">
          <span className="said-no">
            Вършиш работа, която никой не ти плаща, и спориш за цената.
          </span>
          <span className="said-yes">
            Всяка уговорка е записана с цена, дата и „да“ от клиента.
          </span>
        </p>
        <div className="said-total num">
          <span className="said-sign" aria-hidden="true" />
          <span className="sr-only">{kept ? "плюс" : "минус"} </span>2 240 €
        </div>
      </div>
    </section>
  );
}
