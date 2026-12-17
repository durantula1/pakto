"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { applyAuthHint, verifyAuthHint } from "@/lib/auth/session-hint";

/*
 * The interactive parts of the landing page. The page itself (landing.tsx) is a Server Component, so
 * only these islands ship and hydrate as JavaScript; everything else is plain HTML.
 */

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Page-wide behaviour that works on the server-rendered HTML: the auth hint, reveal on scroll (`.rv`)
 * and the struck phrases (`.phr`) driven by scroll. Renders nothing.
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

    const phrases = [...root.querySelectorAll<HTMLElement>(".phr")];
    const onScroll = () => {
      for (const phrase of phrases) {
        const top = phrase.getBoundingClientRect().top;
        const s = Math.max(
          0,
          Math.min(1, (innerHeight * 0.72 - top) / (innerHeight * 0.25)),
        );
        phrase.style.setProperty("--s", String(s));
        phrase.style.setProperty("--o", s > 0.95 ? "1" : "0");
        phrase.classList.toggle("done", s > 0.95);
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

const eur = (n: number) =>
  `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} €`;

/** Hero: offer → change → yes, on a loop. `children` is the server-rendered text under the heading. */
export function HeroStage({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState(2);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (reducedMotion()) return;
    let timer: number | undefined;
    // Not during the effect itself: the first frame starts the loop on "Оферта.".
    const frame = requestAnimationFrame(() => {
      setLive(true);
      setStage(0);
    });
    let current = 0;
    const next = () => {
      current = (current + 1) % 3;
      setStage(current);
      timer = window.setTimeout(next, current === 2 ? 3600 : 2400);
    };
    timer = window.setTimeout(next, 2600);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  const v2 = stage >= 1;
  const yes = stage === 2;

  return (
    <div className="g12 hgrid">
      <div className="hl">
        <div className="lbl">
          <i />
          Оферти · Промени · Проекти
        </div>
        <h1 className={`h1${live ? " live" : ""}`}>
          {["Оферта.", "Промяна.", "Да."].map((word, index) => (
            <span
              key={word}
              className={`ln${stage === index ? " on" : ""}${index === 2 ? " ok" : ""}`}
            >
              <span className={index === 2 ? "da" : undefined}>
                {word}
                <sup>{["v1", "v2", "✓ 14:32"][index]}</sup>
              </span>
            </span>
          ))}
        </h1>
        {children}
      </div>
      <div className="hc" aria-hidden="true">
        <div className={`card${v2 ? " v2" : ""}${yes ? " ok" : ""}`}>
          <div className="ch">
            <span className="lbl">Студио Линия · №0218</span>
            <span className={`tag ${["b", "w", "ok"][stage]}`}>
              {["v1 · изпратена", "v2 · разлики", "v2 · одобрена"][stage]}
            </span>
          </div>
          <div className="ct">
            <b>Кухня, ул. Шипка 9</b>
            <span>за Г. Иванов · срок 32 дни</span>
          </div>
          <div className="rows">
            <div className="r">
              <span>Шкафове, 4,2 л.м.</span>
              <span>5 460 €</span>
            </div>
            <div className="r chg">
              <span>Плот {v2 ? "гранит" : "кварц"}</span>
              <span>
                {v2 ? (
                  <>
                    <span className="old">1 974</span>1 754 €
                  </>
                ) : (
                  "1 974 €"
                )}
              </span>
            </div>
            <div className="r">
              <span>Монтаж</span>
              <span>720 €</span>
            </div>
            <div className="r new">
              <span>+ Осветление под шкафовете</span>
              <span>540 €</span>
            </div>
          </div>
          <div className="tot">
            <div>
              <span className="lbl">Общо без ДДС</span>
              <small>{v2 ? "+320 € спрямо v1" : ""}</small>
            </div>
            <b>{v2 ? eur(8474) : eur(8154)}</b>
          </div>
          <div className="act">
            <div className="yes">
              {yes ? "✓ Одобрено · 14:32" : "Одобрявам"}
            </div>
            <div className="no">Искам промяна</div>
          </div>
        </div>
        <div className="cap">
          <span>Така го вижда клиентът</span>
          <span>{stage + 1} / 3</span>
        </div>
      </div>
    </div>
  );
}

type Note = {
  from: string;
  text: string;
  when: string;
  what: string;
  tag: string;
  tone?: "ok";
  bg: string;
  x: string;
  y: string;
  r: string;
  o: number;
};

const notes: Note[] = [
  {
    from: "Viber · Мария",
    text: "Може ли и осветление под шкафовете?",
    when: "20.11 · 11:08",
    what: "Поискана промяна към v1",
    tag: "промяна",
    bg: "#efeaff",
    x: "4%",
    y: "8%",
    r: "-3deg",
    o: 2,
  },
  {
    from: "SMS",
    text: "Колко ще излезе общо в крайна сметка?",
    when: "18.11 · 19:40",
    what: "Клиентът отвори оферта v1",
    tag: "отворена",
    bg: "#fff",
    x: "56%",
    y: "6%",
    r: "2deg",
    o: 1,
  },
  {
    from: "Имейл",
    text: "oferta_FINAL_2_nova(1).pdf",
    when: "18.11 · 09:14",
    what: "Оферта v1 изпратена и заключена",
    tag: "изпратена",
    bg: "#fff",
    x: "30%",
    y: "27%",
    r: "-1.5deg",
    o: 0,
  },
  {
    from: "Бележка",
    text: "плот кварц или гранит?? да питам",
    when: "20.11 · 13:55",
    what: "Изпратена v2 с разликите",
    tag: "изпратена",
    bg: "#fff6b8",
    x: "64%",
    y: "33%",
    r: "4deg",
    o: 3,
  },
  {
    from: "Телефон",
    text: "3 пропуснати обаждания · Г. Иванов",
    when: "20.11 · 14:32",
    what: "✓ v2 одобрена · 8 474 €",
    tag: "одобрена",
    tone: "ok",
    bg: "#ffe1dc",
    x: "6%",
    y: "50%",
    r: "2deg",
    o: 4,
  },
  {
    from: "Viber · Иван (монтаж)",
    text: "Шефе, коя е последната цена?",
    when: "21.11 · 08:00",
    what: "Екипът работи по одобрената v2",
    tag: "в работа",
    bg: "#efeaff",
    x: "46%",
    y: "60%",
    r: "-2.5deg",
    o: 5,
  },
  {
    from: "Тетрадка",
    text: "аванс — дали е платил?",
    when: "21.11 · 10:20",
    what: "Аванс 30% · 2 542 € · платен",
    tag: "платено",
    tone: "ok",
    bg: "#fff6b8",
    x: "20%",
    y: "77%",
    r: "-5deg",
    o: 6,
  },
];

/** Before/after: tidies itself once when scrolled into view, unless the visitor already picked. */
export function BeforeAfter() {
  const [ordered, setOrdered] = useState(false);
  const touched = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        timer = window.setTimeout(
          () => {
            if (!touched.current) setOrdered(true);
          },
          reducedMotion() ? 0 : 1500,
        );
        observer.disconnect();
      },
      { threshold: 0.5 },
    );
    if (boxRef.current) observer.observe(boxRef.current);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const pick = (value: boolean) => {
    touched.current = true;
    setOrdered(value);
  };

  return (
    <>
      <div className="col-span-full">
        <div className="tg" role="group" aria-label="Преди и след">
          <button
            type="button"
            aria-pressed={!ordered}
            onClick={() => pick(false)}
          >
            Без Pakto
          </button>
          <button
            type="button"
            className="b"
            aria-pressed={ordered}
            onClick={() => pick(true)}
          >
            С Pakto
          </button>
        </div>
      </div>
      <div ref={boxRef} className={`ba${ordered ? " ord" : ""}`}>
        <div className="hdr" aria-hidden="true">
          <span>Кога</span>
          <span>Какво</span>
          <span className="justify-self-end">Статус</span>
        </div>
        {notes.map((note) => (
          <div
            key={note.o}
            className={`mm${note.tone ? " ok" : ""}`}
            style={
              {
                "--bg": note.bg,
                "--cx": note.x,
                "--cy": note.y,
                "--cr": note.r,
                "--o": note.o,
              } as React.CSSProperties
            }
          >
            <div className="c" aria-hidden={ordered}>
              <small>{note.from}</small>
              {note.text}
            </div>
            <div className="o" aria-hidden={!ordered}>
              <span className="t">{note.when}</span>
              <span className="x">{note.what}</span>
              <span className={`s tag${note.tone ? " ok" : ""}`}>
                {note.tag}
              </span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * The sideways process: on wide screens vertical scroll moves the server-rendered panels (`children`)
 * sideways and updates the step counter.
 */
export function ProcessTrack({ children }: { children: ReactNode }) {
  const hzRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(1);

  useEffect(() => {
    const onScroll = () => {
      const hz = hzRef.current;
      const track = trackRef.current;
      const stick = stickRef.current;
      if (!hz || !track || !stick) return;
      if (innerWidth <= 768) {
        track.style.transform = "";
        return;
      }
      const total = hz.offsetHeight - stick.offsetHeight;
      const p = Math.max(
        0,
        Math.min(1, -hz.getBoundingClientRect().top / total),
      );
      const max = track.scrollWidth - innerWidth;
      track.style.transform = `translate3d(${-p * max}px,0,0)`;
      stick.style.setProperty("--p", String(p));
      setStep(Math.min(4, Math.floor(p * 3.999) + 1));
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    onScroll();
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div ref={hzRef} className="hz">
      <div ref={stickRef} className="stick">
        <div className="hd pad mono">
          <span>Процес</span>
          <div className="bar">
            <i />
          </div>
          <span>{step} / 4</span>
        </div>
        <div ref={trackRef} className="track">
          {children}
        </div>
      </div>
    </div>
  );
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
    offer: ["v2 · одобрена", "ok"],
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
    team: ["Иван · монтаж", "Петя · офис", "Влади"],
    last: ["Аванс 30% платен", "21.11 · 10:20"],
  },
  {
    st: "wait",
    name: "Нов сайт за хотел",
    client: "Хотел Морско ООД",
    offer: ["v1 · чака клиента", "b"],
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
    team: ["Мира · дизайн", "Стоян · код"],
    last: ["Клиентът отвори офертата", "вчера · 19:40"],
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
      ["Меню и декор", "v3 · чака", "n"],
      ["Събитието", "14.06", ""],
      ["Приключване", "", ""],
    ],
    team: ["Ани · координатор", "Кетъринг Вкус"],
    last: ["„Може ли да са 140 гости?“", "днес · 09:12"],
  },
  {
    st: "late",
    name: "Баня, ж.к. Лозенец",
    client: "М. Петрова",
    offer: ["v2 · одобрена", "ok"],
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
    team: ["Иван · бригада", "Петя · офис"],
    last: ["Нов срок, изпратен на клиента", "днес · 08:30"],
  },
  {
    st: "done",
    name: "Офис обзавеждане",
    client: "Нова Тех АД",
    offer: ["v1 · одобрена", "ok"],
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
    team: ["Ники · проект", "Цех"],
    last: ["Окончателно плащане получено", "05.11 · 16:02"],
  },
];

const filters = [
  { id: "all", label: "Всички" },
  { id: "wait", label: "Чакат клиента" },
  { id: "work", label: "В работа" },
  { id: "late", label: "Закъсняват" },
  { id: "done", label: "Приключени" },
] as const;

/** The demo projects table: filters and one open row at a time. */
export function ProjectsBoard() {
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [open, setOpen] = useState<number | null>(0);
  const countOf = (id: string) =>
    id === "all" ? board.length : board.filter((p) => p.st === id).length;

  return (
    <>
      <div className="pfil" role="group" aria-label="Филтър">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label} <i>{countOf(item.id)}</i>
          </button>
        ))}
      </div>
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
                    <span className="late">{project.due} ⚠</span>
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
                  <h5>Етапи</h5>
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
                  <h5>Екип</h5>
                  <div className="team">
                    {project.team.map((person) => (
                      <span key={person}>{person}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <h5>Последно</h5>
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

const benefits = {
  biz: [
    [
      "Пари",
      "Всяка допълнителна работа се плаща.",
      "Клиентът одобрява всяка промяна с цена и срок, преди работата по нея да започне. Край на „дребните“ допълнения, които подаряваш.",
    ],
    [
      "Време",
      "По-малко обаждания и гонене на клиенти.",
      "Клиентът сам вижда офертата, етапите и плащанията, а плочката и цвета избира в портала, не по телефона. Ти получаваш известие, когато има нужда от теб.",
    ],
    [
      "Спокойствие",
      "Спорът приключва, преди да е започнал.",
      "Всяко решение е записано с версия, дата и час. Ако някой не помни, отваряш историята, а не стари чатове.",
    ],
    [
      "Плащания",
      "Знаеш колко ти дължат и до кога.",
      "Аванс, междинни и окончателно плащане, обвързани с одобрената сума. Виждаш кое е платено и кое закъснява.",
    ],
    [
      "Имидж",
      "Изглеждаш като голяма фирма.",
      "Изчистена оферта с твоето лого и личен портал за всеки клиент. Професионализмът личи още преди първия работен ден.",
    ],
    [
      "Екип",
      "Всички работят по една версия.",
      "Монтажът и офисът виждат одобреното, а не „както се бяхме разбрали“. Всеки има своя роля и свои права.",
    ],
  ],
  cli: [
    [
      "Яснота",
      "Вижда точно какво плаща.",
      "Позиции, количества, срок и плащания на едно място, удобни за четене на телефон.",
    ],
    [
      "Лекота",
      "Без регистрация и без парола.",
      "Отваря личния си линк и решава от телефона, когато му е удобно.",
    ],
    [
      "Контрол",
      "Нищо не се променя без неговото „да“.",
      "Всяка промяна е с цена и с разликата спрямо предишната версия. Без изненади накрая.",
    ],
    [
      "Доверие",
      "Може да провери всичко по всяко време.",
      "Договореното остава в историята на проекта, а след всяко решение клиентът получава копие по имейл.",
    ],
  ],
} as const;

/** "Ползи": the business / client tabs. */
export function BenefitsTabs() {
  const [tab, setTab] = useState<"biz" | "cli">("biz");

  return (
    <>
      <div className="tg btabs" role="group" aria-label="Ползи">
        <button
          type="button"
          aria-pressed={tab === "biz"}
          onClick={() => setTab("biz")}
        >
          За твоя бизнес
        </button>
        <button
          type="button"
          aria-pressed={tab === "cli"}
          onClick={() => setTab("cli")}
        >
          За клиентите ти
        </button>
      </div>
      <div className="bl rows-list" key={tab}>
        {benefits[tab].map(([key, title, text], index) => (
          <div
            className="br blue"
            key={title}
            style={{ "--i": index } as React.CSSProperties}
          >
            <span className="k">{key}</span>
            <h3>{title}</h3>
            <p className="d">{text}</p>
          </div>
        ))}
      </div>
    </>
  );
}
