"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { mountStory, type Story } from "./scroll-story";

/*
 * The hero of the home page: a firm's projects and the client's "да" on the first screen; on scroll the "да"
 * goes through the offer and the project (32 days run by) and ends as one of all projects. Five trades take
 * turns until the visitor scrolls, and the one on screen then tells the whole story. All of it is made up.
 */

type Trade = {
  tab: string;
  offer: string;
  project: string;
  approved: string;
  ask: string;
  /** What the change in version 2 cost. */
  more: number;
  rows: [string, number][];
  stages: [string, string, string];
  team: [string, string];
  /** What the two do before and during each stage, and after the last one. */
  jobs: [string, string][];
  /** The firm's other projects: the late one, the paid one, the one with a change. */
  others: [string, number][];
};

const trades: Trade[] = [
  {
    tab: "Събития",
    offer: "Агенция Повод, оферта № 0114",
    project: "Сватба, Елена и Мартин",
    approved: "Елена Димова одобри в 18:05",
    ask: "Ще бъдем 140 гости, не 120.",
    more: 800,
    rows: [
      ["Кетъринг, 140 гости", 5600],
      ["Зала и декор", 3200],
      ["Музика и озвучаване", 1300],
      ["Фотограф", 900],
    ],
    stages: ["Зала и декор", "Меню и музика", "Денят на сватбата"],
    team: ["Ани", "Стефан"],
    jobs: [
      ["избира цветята", "резервира залата"],
      ["уточнява менюто", "поръчва озвучаването"],
      ["посреща гостите", "води програмата"],
      ["свободна", "свободен"],
    ],
    others: [
      ["Фирмено парти", 4200],
      ["Кръщене, Варна", 1900],
      ["Рожден ден, 40 гости", 2350],
    ],
  },
  {
    tab: "Обзавеждане",
    offer: "Студио Линия, оферта № 0218",
    project: "Кухня, ул. Шипка 9",
    approved: "Георги Иванов одобри в 14:32",
    ask: "Може ли плотът да е гранит?",
    more: 320,
    rows: [
      ["Шкафове, 4,2 л.м.", 5460],
      ["Плот гранит", 1754],
      ["Монтаж", 720],
      ["Осветление под шкафовете", 540],
    ],
    stages: ["Демонтаж", "Шкафове и плот", "Монтаж и край"],
    team: ["Иван", "Петя"],
    jobs: [
      ["демонтаж", "поръчва шкафовете"],
      ["монтира шкафовете", "доставя плота"],
      ["последни корекции", "готви предаването"],
      ["свободен", "свободна"],
    ],
    others: [
      ["Баня, Лозенец", 3860],
      ["Офис, Младост", 6200],
      ["Дневна, Бояна", 5150],
    ],
  },
  {
    tab: "Сайтове",
    offer: "Студио Пиксел, оферта № 0067",
    project: "Сайт за хотел Бриз",
    approved: "Ива Колева одобри в 10:05",
    ask: "Трябва ни и версия на английски.",
    more: 900,
    rows: [
      ["Програмиране", 2600],
      ["Дизайн на 8 страници", 1800],
      ["Система за резервации", 1150],
      ["Версия на английски", 900],
    ],
    stages: ["Дизайн", "Програмиране", "Проверка и пускане"],
    team: ["Мария", "Виктор"],
    jobs: [
      ["рисува началната", "подготвя текстовете"],
      ["прави резервациите", "качва снимките"],
      ["последни корекции", "проверява на телефон"],
      ["свободна", "свободен"],
    ],
    others: [
      ["Онлайн магазин", 7800],
      ["Сайт за клиника", 3400],
      ["Меню за ресторант", 1250],
    ],
  },
  {
    tab: "Климатици",
    offer: "Климат Сервиз, оферта № 0352",
    project: "Климатици, офис Младост",
    approved: "Николай Петков одобри в 09:18",
    ask: "Може ли климатик и в склада?",
    more: 1330,
    rows: [
      ["Климатици, 4 бр.", 4600],
      ["Монтаж, 4 бр.", 720],
      ["Стойки и тръби", 460],
      ["Профилактика за година", 240],
    ],
    stages: ["Доставка", "Монтаж", "Пускане и проба"],
    team: ["Димо", "Румен"],
    jobs: [
      ["взима климатиците", "пробива стените"],
      ["монтира в офиса", "монтира в склада"],
      ["пуска и проверява", "показва на клиента"],
      ["свободен", "свободен"],
    ],
    others: [
      ["Хотел, 12 стаи", 16800],
      ["Апартамент, Дианабад", 1380],
      ["Кафене, Център", 2760],
    ],
  },
  {
    tab: "Фотография",
    offer: "Студио Кадър, оферта № 0091",
    project: "Снимки за каталог",
    approved: "Радост Илиева одобри в 16:47",
    ask: "Искаме още двайсет обработени снимки.",
    more: 300,
    rows: [
      ["Снимки, 2 дни", 1200],
      ["Обработка, 60 снимки", 900],
      ["Студио и осветление", 480],
      ["Видео за мрежите", 420],
    ],
    stages: ["Снимки", "Обработка", "Предаване"],
    team: ["Калин", "Нора"],
    jobs: [
      ["снима продуктите", "подрежда студиото"],
      ["избира кадрите", "обработва снимките"],
      ["монтира видеото", "качва файловете"],
      ["свободен", "свободна"],
    ],
    others: [
      ["Семейна фотосесия", 280],
      ["Хотел, Банско", 1650],
      ["Бал, 12 клас", 950],
    ],
  },
];

const digits = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
const eur = (n: number) => `${digits(n)}\u00a0€`;
const total = (trade: Trade) => trade.rows.reduce((sum, [, n]) => sum + n, 0);

/** Progress, status tag and its colour, for the project of the story and the three others. */
const states = [
  [0.55, "wait", "етап 2 от 3"],
  [0.7, "late", "закъснява с 2 дни"],
  [1, "ok", "платен"],
  [0.15, "warn", "иска промяна"],
] as const;

const DAYS = 32;
/** First and last day of each stage. */
const plan = [
  [0, 6],
  [6, 24],
  [24, DAYS],
];
/** The part of the price paid with none, one, two and all stages accepted. */
const paidParts = [0.3, 0.6, 0.8, 1];
const news = [
  "Офертата е одобрена",
  "Етап\u00a01 е приет",
  "Етап\u00a02 е приет",
  "Клиентът прие всичко",
];

const picture: Omit<Story, "time"> = {
  mark: "да",
  picture: "да",
  home: [0.62, 0.5],
  names: [
    "Сайт за хотел",
    "Сватба",
    "Баня, Лозенец",
    "Лого",
    "Фирмено парти",
    "Градина, Бояна",
    "Онлайн магазин",
    "Офис, Младост",
    "Фотосесия",
    "Покрив, Банкя",
    "Климатици",
    "Витрина",
    "Каталог",
  ],
  amount: (k) => eur(900 + k * 130),
  size: (w, h, phone, text) =>
    phone
      ? { cols: 24, rows: 22, w: w * 0.92, h: h * 0.56 }
      : {
          cols: 34,
          rows: 20,
          w: Math.min(w * 0.8, h * 1.35),
          h: Math.min(h * 0.61, h * 0.88 - text),
        },
  flags: (phone) => [
    { at: [0.2, 0.62], color: "#c2371f" },
    { at: [phone ? 0.12 : 0.46, 0.08], color: "#d07a00" },
    { at: [0.93, 0.8], color: "#0b7a42" },
  ],
};

/** Shows day 1 to 32 of the project. It runs on every scroll frame, so it writes to the page directly. */
function runDays(root: HTMLElement, trade: Trade, q: number, shown: string) {
  const all = (name: string) =>
    root.querySelectorAll<HTMLElement>(`[data-day="${name}"]`);
  const one = (name: string) => all(name)[0];
  const at = q * DAYS;
  const day = Math.max(1, Math.ceil(at));
  const done = plan.filter(([, end]) => at >= end).length;
  const tag = one("tag");
  all("bar").forEach((bar, i) =>
    bar.style.setProperty(
      "--v",
      String(
        Math.min(1, Math.max(0, (at - plan[i][0]) / (plan[i][1] - plan[i][0]))),
      ),
    ),
  );
  one("line").style.transform = `scaleX(${q})`;
  tag.style.transform = `translateX(${q * (tag.parentElement!.clientWidth - tag.offsetWidth)}px)`;
  const key = `${trade.tab} ${day} ${done}`;
  if (key === shown) return key;
  one("far").textContent = tag.textContent = `Ден ${day}`;
  all("state").forEach((node, i) => {
    const [text, color] =
      done > i
        ? ["приет", "var(--ok)"]
        : done === i
          ? ["в работа", "var(--blue)"]
          : ["предстои", "var(--g)"];
    node.textContent = text;
    node.style.color = color;
    all("bar")[i].style.setProperty("--c", color);
  });
  all("job").forEach((node, i) => (node.textContent = trade.jobs[done][i]));
  const sum = total(trade);
  const paid = Math.round(sum * paidParts[done]);
  one("paid").textContent = eur(paid);
  one("rest").textContent =
    done === 3 ? "всичко е платено" : `остават ${eur(sum - paid)}`;
  one("news").textContent = news[done];
  return key;
}

export function HeroStory({
  start,
  finish,
}: {
  /** The sign-up buttons on the first screen and after the last scene. */
  start: ReactNode;
  finish: ReactNode;
}) {
  const [picked, setPicked] = useState(0);
  const [turned, setTurned] = useState(false);
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof mountStory> | null>(null);
  const current = useRef(trades[0]);
  const auto = useRef(true);
  const held = useRef(false);
  const trade = trades[picked];
  const sum = total(trade);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    let shown = "";
    const mounted = mountStory(node, {
      ...picture,
      time: (q) => (shown = runDays(node, current.current, q, shown)),
    });
    engine.current = mounted;
    return () => {
      mounted.destroy();
      engine.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    current.current = trades[picked];
    const row = tabs.current;
    const tab = row?.children[picked] as HTMLElement | undefined;
    if (turned && row && tab)
      row.scrollTo({ left: tab.offsetLeft, behavior: "smooth" });
    engine.current?.refresh();
  }, [picked, turned]);

  // The trades take turns while the visitor is at the top. Whichever is on screen then stays for the story.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!auto.current || held.current || document.hidden) return;
      if (!engine.current?.atTop()) return;
      setTurned(true);
      setPicked((index) => (index + 1) % trades.length);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  const projects: [string, number][] = [[trade.project, sum], ...trade.others];

  return (
    <header ref={root} id="hero-story" className="story">
      <div className="st-stage">
        <section className="st-scene st-s1">
          <div
            className="st-ly st-far st-f1 num"
            data-scene="1"
            data-speed=".35"
            aria-hidden="true"
          >
            {digits(sum)}
          </div>
          <div className="st-ly st-txt st-t1" data-scene="1" data-speed=".8">
            <h2>Записано с цена и срок.</h2>
            <p>
              Клиентът чете офертата на телефона си, иска промяна и одобрява,
              без регистрация.
            </p>
          </div>
          <div className="st-ly st-sheet" data-scene="1" data-speed="1.05">
            <div className="st-top">
              <span>{trade.offer}</span>
              <b>Версия 2</b>
            </div>
            <h3>{trade.project}</h3>
            <ul>
              {trade.rows.map(([name, price]) => (
                <li key={name}>
                  <span>{name}</span>
                  <span className="num">{eur(price)}</span>
                </li>
              ))}
            </ul>
            <div className="st-sum">
              <div>
                Общо без ДДС
                <b className="num">{eur(sum)}</b>
                Срок {DAYS} дни
              </div>
              <div className="st-slot" data-slot="1" />
            </div>
          </div>
          <div
            className="st-ly st-near st-said st-n1"
            data-scene="1"
            data-speed="1.75"
          >
            „{trade.ask}“
          </div>
          <div
            className="st-ly st-near st-note st-n2 num"
            data-scene="1"
            data-speed="2.3"
          >
            +{eur(trade.more)} от версия 1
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
            <h2>Всичко по проекта е пред теб.</h2>
          </div>
          <div className="st-ly st-card st-k0" data-scene="2" data-speed="1">
            <div className="st-slot" data-slot="2" />
            <p data-day="news" />
          </div>
          <div className="st-ly st-card st-k1" data-scene="2" data-speed="1.35">
            <h3>Етапи</h3>
            <ul>
              {trade.stages.map((stage, index) => (
                <li key={index}>
                  <div>
                    <span>{stage}</span>
                    <span data-day="state" />
                  </div>
                  <i data-day="bar" />
                </li>
              ))}
            </ul>
          </div>
          <div className="st-ly st-card st-k2" data-scene="2" data-speed="1.9">
            <h3>Платено</h3>
            <b className="num" data-day="paid" />
            <p className="num" data-day="rest" />
          </div>
          <div className="st-ly st-card st-k3" data-scene="2" data-speed="2.5">
            <h3>Екипът днес</h3>
            <ul>
              {trade.team.map((person, index) => (
                <li key={index}>
                  <span>{person}</span>
                  <span data-day="job" />
                </li>
              ))}
            </ul>
          </div>
          <div className="st-ly st-days" data-scene="2" data-speed="1">
            <div className="st-track">
              <i data-day="line" />
              <b className="num" data-day="tag" />
            </div>
            <div className="num">
              <span>3 ноември</span>
              <span>Срок 4 декември</span>
            </div>
          </div>
        </section>

        <section className="st-scene st-s3">
          <canvas aria-hidden="true" />
          <p className="st-flag st-late" data-flag="0">
            Онлайн магазин: закъснява с 2 дни
          </p>
          <p className="st-flag st-warn" data-flag="1">
            Сватба: клиентът иска промяна
          </p>
          <p className="st-flag st-ok" data-flag="2">
            Офис, Младост: платен
          </p>
          <div className="st-ly st-txt st-t3" data-scene="3" data-speed="1.5">
            <h2>Всички проекти на едно място.</h2>
            {finish}
          </div>
        </section>

        <section className="st-scene st-s0 on">
          <div className="st-fill" />
          <div className="st-mark" aria-hidden="true">
            да
          </div>
          <div className="st-ly st-t0" data-scene="0" data-speed=".55">
            <h1>Дръж всеки проект под контрол.</h1>
            <p className="st-lead">
              С Pakto фирмата ти води проектите си на едно място: оферти, етапи,
              срокове, екип и плащания. Клиентът одобрява от телефона си, без
              регистрация.
            </p>
            {start}
          </div>
          <div
            className="st-ly st-board"
            data-scene="0"
            data-speed=".95"
            onPointerEnter={() => {
              held.current = true;
            }}
            onPointerLeave={() => {
              held.current = false;
            }}
            onFocus={() => {
              held.current = true;
            }}
            onBlur={() => {
              held.current = false;
            }}
          >
            <div
              ref={tabs}
              className="st-trades"
              role="group"
              aria-label="Примери от различни сфери"
            >
              {trades.map(({ tab }, index) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={index === picked}
                  onClick={() => {
                    auto.current = false;
                    setTurned(true);
                    setPicked(index);
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
            <ul key={picked} data-turned={turned ? "" : undefined}>
              {projects.map(([name, price], index) => {
                const [done, tone, status] = states[index];
                return (
                  <li key={name}>
                    <b>{name}</b>
                    <span className="num">{eur(price)}</span>
                    <i
                      style={
                        {
                          "--v": done,
                          "--c": tone === "ok" ? "var(--ok)" : undefined,
                        } as CSSProperties
                      }
                    />
                    <em className={`st-${tone}`}>{status}</em>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="st-ly st-client" data-scene="0" data-speed="1.7">
            <p>Телефонът на клиента</p>
            <b>{trade.project}</b>
            <strong className="num">{eur(sum)}</strong>
            <div className="st-cell" data-slot="0">
              да
            </div>
            <small>{trade.approved}</small>
          </div>
        </section>
      </div>
    </header>
  );
}
