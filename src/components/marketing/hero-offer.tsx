"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { clock, setDecision } from "./decision-store";
import { Lean, PaperScene } from "./paper-scene";

/*
 * The hero of the home page: the visitor plays the client on a sample offer. Asking for a change brings
 * version 2 with the differences marked; approving turns the blue field green and records the real time.
 * The three samples are made up; the flow is the one in the client portal.
 */

type Row = { name: string; sum: string; was?: string; added?: boolean };
type Version = { rows: Row[]; total: string; term: string; diff?: string };
type Sample = {
  tab: string;
  firm: string;
  number: string;
  project: string;
  client: string;
  ask: string;
  versions: [Version, Version];
};

const samples: Sample[] = [
  {
    tab: "Ремонт",
    firm: "Студио Линия",
    number: "№ 0218",
    project: "Кухня, ул. Шипка 9",
    client: "Георги Иванов",
    ask: "Може ли плотът да е гранит? И осветление под шкафовете.",
    versions: [
      {
        rows: [
          { name: "Шкафове, 4,2 л.м.", sum: "5 460 €" },
          { name: "Плот кварц", sum: "1 974 €" },
          { name: "Монтаж", sum: "720 €" },
        ],
        total: "8 154 €",
        term: "32 дни",
      },
      {
        rows: [
          { name: "Шкафове, 4,2 л.м.", sum: "5 460 €" },
          { name: "Плот гранит", sum: "1 754 €", was: "1 974" },
          { name: "Монтаж", sum: "720 €" },
          { name: "Осветление под шкафовете", sum: "540 €", added: true },
        ],
        total: "8 474 €",
        term: "32 дни",
        diff: "+320 €",
      },
    ],
  },
  {
    tab: "Уебсайт",
    firm: "Студио Мира",
    number: "№ 0067",
    project: "Нов сайт за хотел",
    client: "Хотел Морско ООД",
    ask: "Искаме гостите да плащат онлайн. И сайтът да е и на английски.",
    versions: [
      {
        rows: [
          { name: "Дизайн и прототип", sum: "2 900 €" },
          { name: "Разработка", sum: "4 600 €" },
          { name: "Резервации", sum: "1 600 €" },
        ],
        total: "9 100 €",
        term: "45 дни",
      },
      {
        rows: [
          { name: "Дизайн и прототип", sum: "2 900 €" },
          { name: "Разработка", sum: "4 600 €" },
          { name: "Резервации с плащане", sum: "2 050 €", was: "1 600" },
          { name: "Английска версия", sum: "780 €", added: true },
        ],
        total: "10 330 €",
        term: "52 дни",
        diff: "+1 230 €",
      },
    ],
  },
  {
    tab: "Събитие",
    firm: "Агенция Повод",
    number: "№ 0131",
    project: "Сватба в Пловдив",
    client: "Ели и Никола",
    ask: "Може ли да са 140 гости? И фотограф за целия ден.",
    versions: [
      {
        rows: [
          { name: "Зала и меню, 120 гости", sum: "9 600 €" },
          { name: "Декор и цветя", sum: "3 100 €" },
          { name: "Музика", sum: "1 400 €" },
        ],
        total: "14 100 €",
        term: "14.06",
      },
      {
        rows: [
          { name: "Зала и меню, 140 гости", sum: "11 200 €", was: "9 600" },
          { name: "Декор и цветя", sum: "3 100 €" },
          { name: "Музика", sum: "1 400 €" },
          { name: "Фотограф, цял ден", sum: "1 200 €", added: true },
        ],
        total: "16 900 €",
        term: "14.06",
        diff: "+2 800 €",
      },
    ],
  },
];

type Step = "v1" | "asked" | "v2" | "yes";
type Entry = { at: string; text: string };

/** `children` is the server-rendered text and buttons under the heading. */
export function HeroOffer({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState(0);
  const [step, setStep] = useState<Step>("v1");
  const [version, setVersion] = useState<0 | 1>(0);
  const [log, setLog] = useState<Entry[]>([]);
  const heroRef = useRef<HTMLElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);

  const sample = samples[picked];
  const offer = sample.versions[version];
  const yes = step === "yes";

  const reset = (index = picked) => {
    setPicked(index);
    setStep("v1");
    setVersion(0);
    setLog([]);
    setDecision(null);
  };

  // The firm "answers" the request with version 2 a moment later.
  useEffect(() => {
    if (step !== "asked") return;
    const timer = window.setTimeout(() => {
      setVersion(1);
      setStep("v2");
      setLog((entries) => [
        ...entries,
        { at: clock(new Date()), text: "Версия 2 е изпратена" },
      ]);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [step]);

  // The button that was pressed is gone, so keyboard and screen-reader users continue from the result.
  useEffect(() => {
    if (yes) doneRef.current?.focus({ preventScroll: true });
  }, [yes]);

  const ask = () => {
    setStep("asked");
    setLog([{ at: clock(new Date()), text: "Поискана промяна" }]);
  };

  const approve = (event: React.MouseEvent<HTMLButtonElement>) => {
    // The green spreads from the pressed button.
    const hero = heroRef.current;
    if (hero) {
      const box = hero.getBoundingClientRect();
      const button = event.currentTarget.getBoundingClientRect();
      hero.style.setProperty(
        "--x",
        `${button.left - box.left + button.width / 2}px`,
      );
      hero.style.setProperty(
        "--y",
        `${button.top - box.top + button.height / 2}px`,
      );
    }
    const at = new Date();
    setStep("yes");
    setLog((entries) => [
      ...entries,
      { at: clock(at), text: `Версия ${version + 1} е одобрена` },
    ]);
    setDecision({
      at,
      project: sample.project,
      firm: sample.firm,
      version: version + 1,
      total: offer.total,
    });
  };

  return (
    <header ref={heroRef} data-scene className={yes ? "hero2 yes" : "hero2"}>
      <div className="hero2-flood" aria-hidden="true" />
      <PaperScene kind="hero" on={yes} />
      <div className="hero2-in">
        <div className="hero2-copy">
          <h1>
            {(yes
              ? ["Ти", "каза „да“.", "Pakto го", "записа."]
              : ["Клиентът", "казва „да“.", "Pakto го", "записва."]
            ).map((line, index) => (
              <span key={index}>{line} </span>
            ))}
          </h1>
          {children}
        </div>

        <section
          id="proba"
          className="try"
          aria-label="Пробна оферта, на която отговаряш като клиент"
        >
          <div className="try-top">
            <p>Пробвай. Сега ти си клиентът.</p>
            <div role="group" aria-label="Вид проект" className="try-tabs">
              {samples.map(({ tab }, index) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={index === picked}
                  onClick={() => reset(index)}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <Lean>
            <div className="sheet" data-step={step}>
              <div className="sheet-head">
                <span>
                  {sample.firm}, оферта {sample.number}
                </span>
                <span className="sheet-v" key={version}>
                  Версия {version + 1}
                </span>
              </div>
              <div className="sheet-title">
                <h2>{sample.project}</h2>
                <p>
                  За {sample.client}, срок {offer.term}
                </p>
              </div>
              <ul className="sheet-rows">
                {offer.rows.map((row) => (
                  <li
                    key={`${picked}-${row.name}`}
                    className={row.added || row.was ? "diff" : undefined}
                  >
                    <span>
                      {row.added ? <em>Ново</em> : null}
                      {row.name}
                    </span>
                    <span className="num">
                      {row.was ? <s>{row.was}</s> : null} {row.sum}
                    </span>
                  </li>
                ))}
              </ul>
              {step === "asked" ? (
                <p className="sheet-ask">{sample.ask}</p>
              ) : null}
              <div className="sheet-total">
                <span>
                  Общо без ДДС
                  {offer.diff ? (
                    <small>{offer.diff} спрямо версия 1</small>
                  ) : null}
                </span>
                <b className="num">{offer.total}</b>
              </div>
              <div className="sheet-act">
                {yes ? (
                  <>
                    <p ref={doneRef} tabIndex={-1} className="sheet-done">
                      Одобрено в {log.at(-1)?.at}
                    </p>
                    <button type="button" onClick={() => reset()}>
                      Отначало
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="sheet-yes"
                      disabled={step === "asked"}
                      onClick={approve}
                    >
                      {step === "asked"
                        ? "Фирмата подготвя версия 2…"
                        : "Одобрявам"}
                    </button>
                    {step === "v1" ? (
                      <button type="button" onClick={ask}>
                        Искам промяна
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </Lean>

          <p className="try-note">
            Тук стига един клик. Истинският клиент пише и името си, и шестцифрен
            код от имейла си.
          </p>
          <ol className="try-log" aria-live="polite" aria-label="История">
            <li>
              <span>Версия 1 е изпратена и заключена</span>
              <span className="num">днес</span>
            </li>
            {log.map((entry) => (
              <li key={entry.text}>
                <span>{entry.text}</span>
                <span className="num">{entry.at}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </header>
  );
}
