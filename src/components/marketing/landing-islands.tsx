"use client";

import { useEffect, useState } from "react";

import { applyAuthHint, verifyAuthHint } from "@/lib/auth/session-hint";

import { clock, day, useDecision } from "./decision-store";

/*
 * The interactive parts of the landing page below the hero (hero-offer.tsx). The page itself (landing.tsx)
 * is a Server Component, so only these islands ship and hydrate as JavaScript; everything else is plain HTML.
 */

/** The auth hint, and `.rv` → `.in` for the four small scenes that play once when they scroll in. */
export function LandingEffects() {
  useEffect(() => {
    // The root layout's inline script runs once per page load; after a client navigation to "/"
    // (say, after signing in) the auth hint is refreshed here.
    applyAuthHint();
    verifyAuthHint();

    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("in");
          reveal.unobserve(entry.target);
        }),
      { threshold: 0.4 },
    );
    document
      .querySelectorAll("main.home .rv")
      .forEach((node) => reveal.observe(node));
    return () => reveal.disconnect();
  }, []);

  return null;
}

type Board = {
  st: "wait" | "work" | "late" | "done";
  name: string;
  client: string;
  offer: [string, "ok" | "b" | "w"];
  seg: string;
  stage: string;
  paid: string;
  pct: number;
  due: string;
  late?: boolean;
  stages: [string, string, "d" | "n" | ""][];
  team: string[];
  last: [string, string];
};

const board: Board[] = [
  {
    st: "work",
    name: "Кухня, ул. Шипка 9",
    client: "Г. Иванов",
    offer: ["версия 2, одобрена", "ok"],
    seg: "ff_",
    stage: "етап 3 от 3",
    paid: "2 542 € / 8 474 €",
    pct: 30,
    due: "12.12",
    stages: [
      ["Демонтаж и замерване", "готово", "d"],
      ["Шкафове и плот", "готово", "d"],
      ["Монтаж и осветление", "до 12.12", "n"],
    ],
    team: ["Иван, монтаж", "Петя, офис", "Влади"],
    last: ["Аванс 30% платен", "21.11, 10:20"],
  },
  {
    st: "wait",
    name: "Нов сайт за хотел",
    client: "Хотел Морско ООД",
    offer: ["версия 1, чака клиента", "b"],
    seg: "____",
    stage: "етап 1 от 4",
    paid: "0 € / 9 100 €",
    pct: 0,
    due: "15.01",
    stages: [
      ["Дизайн и прототип", "след „да“", "n"],
      ["Разработка", "", ""],
      ["Резервации", "", ""],
      ["Пускане", "", ""],
    ],
    team: ["Мира, дизайн", "Стоян, код"],
    last: ["Клиентът отвори офертата", "вчера, 19:40"],
  },
  {
    st: "wait",
    name: "Сватба в Пловдив",
    client: "Ели и Никола",
    offer: ["поискана промяна", "w"],
    seg: "f___",
    stage: "етап 2 от 4",
    paid: "4 230 € / 14 100 €",
    pct: 30,
    due: "14.06",
    stages: [
      ["Аванс и резервации", "готово", "d"],
      ["Меню и декор", "версия 3, чака", "n"],
      ["Събитието", "14.06", ""],
      ["Приключване", "", ""],
    ],
    team: ["Ани, координатор", "Кетъринг Вкус"],
    last: ["„Може ли да са 140 гости?“", "днес, 09:12"],
  },
  {
    st: "late",
    name: "Баня, ж.к. Лозенец",
    client: "М. Петрова",
    offer: ["версия 2, одобрена", "ok"],
    seg: "ffl",
    stage: "етап 3 от 3",
    paid: "9 324 € / 13 320 €",
    pct: 70,
    due: "18.11",
    late: true,
    stages: [
      ["Демонтаж", "готово", "d"],
      ["Хидроизолация", "готово", "d"],
      ["Плочки и довършване", "2 дни закъснение", "n"],
    ],
    team: ["Иван, бригада", "Петя, офис"],
    last: ["Нов срок, изпратен на клиента", "днес, 08:30"],
  },
  {
    st: "done",
    name: "Офис обзавеждане",
    client: "Нова Тех АД",
    offer: ["версия 1, одобрена", "ok"],
    seg: "ffff",
    stage: "етап 4 от 4",
    paid: "21 600 € / 21 600 €",
    pct: 100,
    due: "05.11",
    stages: [
      ["Проект", "готово", "d"],
      ["Производство", "готово", "d"],
      ["Доставка", "готово", "d"],
      ["Монтаж и приемане", "готово", "d"],
    ],
    team: ["Ники, проект", "Цех"],
    last: ["Окончателно плащане получено", "05.11, 16:02"],
  },
];

type Filter = "all" | Board["st"];

/** The sentence above the table is the filter: each part shows the projects it talks about. */
const parts: { id: Board["st"]; text: string; after: string }[] = [
  { id: "wait", text: "Два чакат клиента", after: ", " },
  { id: "late", text: "един закъснява", after: ", " },
  { id: "work", text: "един е в работа", after: " и " },
  { id: "done", text: "един е приключен", after: "." },
];

/** The demo projects table: the sentence filter and one open row at a time. */
export function ProjectsBoard() {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<number | null>(0);

  const pick = (id: Board["st"]) => {
    const next = filter === id ? "all" : id;
    setFilter(next);
    setOpen(next === "all" ? 0 : board.findIndex((p) => p.st === next));
  };

  return (
    <>
      <p className="say" role="group" aria-label="Филтър на проектите">
        {parts.map(({ id, text, after }) => (
          <span key={id}>
            <button
              type="button"
              data-tone={id}
              aria-pressed={filter === id}
              onClick={() => pick(id)}
            >
              {text}
            </button>
            {after}
          </span>
        ))}
      </p>
      <div className="ptb">
        <div className="ph" aria-hidden="true">
          <span>Проект</span>
          <span>Клиент</span>
          <span>Оферта</span>
          <span>Етап</span>
          <span>Платено</span>
          <span>Срок</span>
          <span />
        </div>
        {board.map((project, index) => {
          const hidden = filter !== "all" && project.st !== filter;
          const isOpen = open === index;
          return (
            <div
              key={project.name}
              className={`pi${isOpen ? " open" : ""}${hidden ? " hide" : ""}`}
              inert={hidden}
            >
              <button
                type="button"
                className="prw"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : index)}
              >
                <div>
                  <b>{project.name}</b>
                  <span className="sub">{project.client}</span>
                </div>
                <div className="sub">{project.client}</div>
                <div>
                  <span className={`tag ${project.offer[1]}`}>
                    {project.offer[0]}
                  </span>
                </div>
                <div>
                  <div className="seg">
                    {[...project.seg].map((c, i) => (
                      <i
                        key={i}
                        className={c === "f" ? "f" : c === "l" ? "l" : ""}
                      />
                    ))}
                  </div>
                  <span className="mono sub text-[0.7rem]">
                    {project.stage}
                  </span>
                </div>
                <div className="pay">
                  {project.paid}
                  <div className="bar">
                    <i style={{ width: `${project.pct}%` }} />
                  </div>
                </div>
                <div className="mono">
                  {project.late ? (
                    <span className="late">{project.due}</span>
                  ) : (
                    project.due
                  )}
                </div>
                <div className="chev" aria-hidden="true">
                  +
                </div>
              </button>
              <div className="pd" inert={!isOpen}>
                <div>
                  <h3>Етапи</h3>
                  <div className="stl">
                    {project.stages.map(([name, note, cls]) => (
                      <div key={name} className={cls}>
                        <span>{name}</span>
                        <span>{note}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3>Екип</h3>
                  <div className="team">
                    {project.team.map((person) => (
                      <span key={person}>{person}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <h3>Последно</h3>
                  <div className="ev">
                    {project.last[0]}
                    <small>{project.last[1]}</small>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

const portalRows = [
  [
    "Оферта",
    "Клиентът я одобрява с името си и код от имейла.",
    "Записваш „договорено“ с дата и сума.",
  ],
  [
    "Етапи",
    "Клиентът приема всеки готов етап от телефона си.",
    "Отбелязваш сам кое е готово.",
  ],
  [
    "Плащания",
    "Клиентът вижда какво е платил и колко остава.",
    "Виждате ги само ти и екипът.",
  ],
  [
    "Въпроси",
    "Клиентът ги пише към самата оферта.",
    "Чувате се по телефона, както досега.",
  ],
] as const;

/** "Порталът е по избор": the switch shows what changes in a project with and without the client. */
export function PortalSwitch() {
  const [on, setOn] = useState(true);
  return (
    <div className={on ? "portal on" : "portal"}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="portal-switch"
        onClick={() => setOn(!on)}
      >
        <span className="portal-knob" aria-hidden="true">
          <i />
        </span>
        <span>
          Клиентски портал
          <small>
            {on ? "Включен за този проект" : "Изключен за този проект"}
          </small>
        </span>
      </button>
      <dl aria-live="polite">
        {portalRows.map(([name, withClient, without]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd key={String(on)}>{on ? withClient : without}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const prices = [
  ["Климатик 12000 BTU", "612 €", "689 €"],
  ["Климатик 18000 BTU", "854 €", "931 €"],
] as const;

const hitOffers = [
  ["Оферта 0142, Лозенец", "−231 €"],
  ["Оферта 0139, Младост", "−462 €"],
] as const;

/** A supplier raises a price: which sent offers now earn less, and a new version of each with one button. */
export function PriceRise() {
  const [ready, setReady] = useState<string[]>([]);
  return (
    <div className="rise">
      <div className="rise-prices">
        <h3>Нови цени от доставчика</h3>
        {prices.map(([name, from, to]) => (
          <div className="rise-row" key={name}>
            <span>{name}</span>
            <span className="num">
              <s>{from}</s> {to}
            </span>
          </div>
        ))}
      </div>
      <div className="rise-sum">
        <b className="num">−2 840 €</b>
        <span>по-малко печалба в 7 изпратени оферти</span>
      </div>
      <div className="rise-offers" aria-live="polite">
        {hitOffers.map(([name, loss]) => (
          <div className="rise-row" key={name}>
            <span>
              {name} <span className="num">{loss}</span>
            </span>
            {ready.includes(name) ? (
              <span className="rise-ok">Готова за преглед</span>
            ) : (
              <button
                type="button"
                aria-label={`Нова версия, ${name}`}
                onClick={() => setReady((names) => [...names, name])}
              >
                Нова версия
              </button>
            )}
          </div>
        ))}
        <div className="rise-row">
          <span>
            Още 5 оферти <span className="num">−2 147 €</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** The receipt both sides get. After a "да" in the hero it carries the visitor's own time. */
export function Receipt() {
  const mine = useDecision();
  const rows = [
    ["Проект", mine?.project ?? "Кухня, ул. Шипка 9"],
    ["Одобрил", mine ? "Ти, на пробната оферта" : "Георги Иванов"],
    ["Версия", String(mine?.version ?? 2)],
    ["Дата", mine ? day(mine.at) : "20.11.2026"],
    ["Час", mine ? clock(mine.at) : "14:32:07"],
    ["Потвърдено с", mine ? "един клик, на проба" : "код от имейла"],
    ["Отпечатък", "9f2c 41d8 07be a35c"],
  ];
  return (
    <figure className="receipt">
      <figcaption>
        <span>{mine?.firm ?? "Студио Линия"}</span>
        <span>Пример</span>
      </figcaption>
      <div className="receipt-sum">
        <span>Одобрено</span>
        <b className="num">{mine?.total ?? "8 474 €"}</b>
      </div>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className={name === "Отпечатък" ? "mono" : "num"}>{value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

const viewers = [
  {
    name: "Ти",
    note: "Собственикът вижда всичко и решава кой до какво има достъп.",
  },
  {
    name: "Специалист",
    note: "Работи по етапите и промените. Плащанията и бележките вижда само ако му разрешиш.",
  },
  {
    name: "Клиентът",
    note: "Вижда своя проект, но не и бележките и печалбата ти.",
  },
  {
    name: "Непознат",
    note: "Без личния линк няма какво да отвори.",
  },
] as const;

/** Each fact of the sample project and who sees it, in the order of `viewers`. */
const facts: [string, string, [boolean, boolean, boolean, boolean]][] = [
  ["Проект", "Кухня, ул. Шипка 9", [true, true, true, false]],
  ["Етапи", "2 от 3 готови, срок 12.12", [true, true, true, false]],
  ["Одобрена цена", "8 474 €", [true, true, true, false]],
  ["Платено", "5 932 €", [true, false, true, false]],
  ["Твоя бележка", "Плотът идва в петък", [true, false, false, false]],
  ["Очаквана печалба", "1 860 €", [true, false, false, false]],
];

/** "Всеки вижда само своето.": the same project, blacked out for whoever looks at it. */
export function WhoSees() {
  const [who, setWho] = useState(2);
  return (
    <div className="who">
      <div className="who-tabs" role="group" aria-label="Кой гледа проекта">
        {viewers.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            aria-pressed={index === who}
            onClick={() => setWho(index)}
          >
            {name}
          </button>
        ))}
      </div>
      <dl>
        {facts.map(([name, value, seen]) => (
          <div key={name} data-hidden={seen[who] ? undefined : ""}>
            <dt>{name}</dt>
            <dd>
              <span aria-hidden={!seen[who]}>{value}</span>
              {seen[who] ? null : <span className="sr-only">Скрито</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p aria-live="polite">{viewers[who].note}</p>
    </div>
  );
}

/** The closing line; it remembers the visitor's "да" from the hero. */
export function ClosingLine() {
  const mine = useDecision();
  return (
    <div className="close-line" data-yes={mine ? "" : undefined}>
      <h2>
        {mine ? (
          <>
            Ти каза „да“ в <span className="num">{clock(mine.at)}</span>.
          </>
        ) : (
          <>
            Запиши следващото <span className="close-yes">„да“.</span>
          </>
        )}
      </h2>
      <p>
        {mine
          ? "Така се записва и отговорът на твоя клиент. Създай първата си оферта и му я прати."
          : "Създай проект, направи оферта и я прати на клиента."}{" "}
        Безплатно, докато сме в бета, без банкова карта.
      </p>
    </div>
  );
}
