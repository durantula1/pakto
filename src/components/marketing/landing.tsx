import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { HeroDeck, LandingEffects } from "./landing-islands";
import { DataSecurity } from "./data-security";
import { faqQuestions } from "./faq";
import { FaqItem } from "./faq-item";
import { MobileCtaBar } from "./mobile-cta-bar";
import { ProcessVideo } from "./process-video";
import { LegalTeaser } from "./legal-bento";
import { Pricing } from "./pricing";
import { ProfitSection } from "./profit-section";
import { SiteFooter, SiteNav } from "./site-chrome";

/*
 * The landing page in the "Ясно" design (styles in src/app/site.css). A Server Component: the page is
 * static and cached, and only the interactive parts in landing-islands.tsx ship as JavaScript. Both
 * signed-in and visitor buttons are in the HTML, and `mf-when-in` / `mf-when-out` show one set (see
 * `authHintScript`). The demos below use made-up projects; every claim about the product describes
 * something it does today. No prices while Pakto is in beta.
 *
 * The story (20.12.2026): Pakto runs the whole project, and the client confirms every step. Offers are
 * one way to agree, not the starting point. Section titles stay short (about 40 characters at most);
 * the explanation goes in the paragraph next to them.
 */

const navLinks = [
  { href: "#kak-raboti", label: "Как работи" },
  { href: "#upravlenie", label: "Управление" },
  { href: "#klientat", label: "Клиентът" },
  { href: "#oferti", label: "Оферти" },
  { href: "#vaprosi", label: "Въпроси" },
  { href: "/advokati", label: "За адвокати" },
];

const trades = [
  "ремонти и строителство",
  "обзавеждане и монтаж",
  "интериор и дизайн",
  "адвокатски кантори",
  "уеб и рекламни агенции",
  "събития",
  "автосервизи",
  "поддръжка и абонаменти",
  "фотография и видео",
];

/** 01: where a project lives today, one place per kind of information. */
const scattered = [
  ["Viber", "Уговорки", "„Нали казахме без плочките?“"],
  ["Тетрадка", "Плащания", "„Платих ли аванса?“"],
  ["Календар", "Срокове", "„Кога ще е готово?“"],
  ["Телефон", "Екип", "„Кой отива днес?“"],
  ["Памет", "Одобрения", "„Не съм казвал така.“"],
] as const;

/** 02: five steps, what the firm does (top lane) and what the client does (bottom lane). */
const lanes = [
  {
    step: "Проект",
    you: ["Клиент, етапи, срокове, екип", "един екран за всичко"],
    client: null,
    note: "получава личен линк, без регистрация",
  },
  {
    step: "Договорка",
    you: ["Оферта или „договорено“", "офертата не е задължителна"],
    client: ["Одобрява", "име и код от имейла"],
  },
  {
    step: "Работа",
    you: ["Задачи по етапи", "„Днес“ показва на всеки неговите"],
    client: ["Одобрява промени", "работата започва след „да“"],
  },
  {
    step: "Приемане",
    you: ["Отбелязваш етапа като готов", "клиентът получава имейл"],
    client: ["Приема етапа", "вноската става дължима"],
  },
  {
    step: "Плащане",
    you: ["Потвърждаваш, че парите са дошли", "виждаш какво остава"],
    client: ["Отбелязва „Платих“", "получава разписка"],
  },
] as const;

/** 04: the three things a client confirms, as the client sees them. */
const confirmations = [
  {
    head: "Оферта v2",
    rows: [
      ["Шкафове, 4,2 л.м.", "5 460 €"],
      ["Плот гранит", "1 754 €"],
      ["Общо без ДДС", "8 474 €"],
    ],
    action: "Одобрявам",
    done: "Одобрена · 20.11 · 14:32",
    title: "Договорката",
    optional: true,
    text: "С оферта или без. Ако сте се разбрали по телефона, отбелязваш „договорено“ с дата и сума.",
  },
  {
    head: "Промяна № 2",
    rows: [
      ["+ Осветление под шкафовете", "+540 €"],
      ["Плот кварц → гранит", "−220 €"],
      ["Разлика", "+320 €"],
    ],
    action: "Одобрявам промяната",
    done: "Одобрена · 09.12 · 20:15",
    title: "Всяка промяна",
    optional: false,
    text: "Клиентът вижда разликата ред по ред. Допълнителната работа започва чак след неговото „да“.",
  },
  {
    head: "Етап 2 е готов",
    rows: [
      ["1. Демонтаж", "приет"],
      ["2. Шкафове и плот", "чака теб"],
      ["Вноска за етапа", "2 542 €"],
    ],
    action: "Приемам етапа",
    done: "Приет · 18.12 · 17:40",
    title: "Всеки готов етап",
    optional: false,
    text: "Клиентът приема свършената работа и вноската за етапа става дължима веднага, не в края на проекта.",
  },
] as const;

/** The three ways of working a company picks at sign-up, then what is new for each. */
const workModes = [
  {
    key: "Сам",
    title: "Работиш сам",
    text: "Оферта, срок и плащане, без излишни менюта. Задачите и каталогът се включват, когато ти потрябват.",
    art: "solo",
    alt: "Офертата е одобрена от клиента и платена изцяло.",
    mods: "Оферти · Финанси · Портал",
  },
  {
    key: "Екип",
    title: "Имаш екип",
    text: "Всеки вижда задачите си за деня, а клиентът одобрява и приема готовите етапи от телефона си.",
    art: "team",
    alt: "Задачата на Иван минава в Готово и клиентът приема етап 2 от 3.",
    mods: "Всички модули",
  },
  {
    key: "Договор",
    title: "Имаш подписан договор",
    text: "Отбелязваш „договорено“, а Pakto следи етапите, вноските и месечния абонамент.",
    art: "contract",
    alt: "Абонамент 120 € на месец: платени 3 от 12 вноски, април чака.",
    mods: "Договорено · Финанси · Портал · Задачи",
  },
  {
    key: "По телефона",
    title: "Клиентът не иска линк",
    text: "Разбрахте се по телефона? Записваш уговорката с дата и сума, а клиентът не трябва да прави нищо.",
    art: "phone",
    alt: "След обаждане с клиента записваш, че сте се договорили устно.",
    mods: "Договорено · Финанси · Задачи · Каталог",
  },
] as const;

const workModeWins = [
  [
    "Вноската идва с всеки етап.",
    "Клиентът приема всеки готов етап и вноската за него става дължима веднага, а не в края на проекта.",
  ],
  [
    "Край на „коя плочка казахте?“.",
    "Клиентът избира от снимки в портала, а изборът остава записан.",
  ],
  [
    "Всеки знае какво е днес.",
    "Изгледът „Днес“ показва на всеки от екипа задачите му за деня, подредени по проекти.",
  ],
] as const;

const trust = [
  [
    "Неизменност",
    "Заключени версии",
    "Изпратената оферта не може да се промени. За всяка промяна правиш нова версия, а старата остава в историята.",
  ],
  [
    "Достъп",
    "Линк, който можеш да смениш",
    "Всеки клиент има свой линк, който не може да бъде налучкан. Със „Смени линка“ старият спира да работи веднага.",
  ],
  [
    "Разписка",
    "Копие за клиента",
    "След всяко решение клиентът получава разписка с PDF. Ако нещо не е наред, може да оспори решението и ти веднага ще разбереш.",
  ],
] as const;

/*
 * One tiny product moment per way of working. Each plays its story once when the card scrolls in
 * (CSS in site.css, `.wms-*`) and rests on the final state; with reduced motion only the final state shows.
 */
const callWave = [
  4, 7, 5, 9, 12, 8, 5, 10, 14, 11, 6, 4, 8, 13, 9, 6, 11, 7, 4, 6, 10, 8, 5, 3,
];
const months = ["Я", "Ф", "М", "А", "М", "Ю", "Ю", "А", "С", "О", "Н", "Д"];

function WorkModeScene({ kind }: { kind: (typeof workModes)[number]["art"] }) {
  if (kind === "solo") {
    return (
      <div className="wms wms-solo">
        <div className="wms-head">
          <span>ОФ-014 Баня</span>
          <span className="wms-st">
            <i className="tag b">изпратена</i>
            <i className="tag ok">одобрена</i>
          </span>
        </div>
        <div className="wms-lines mono">
          <span>Плочки, 18 м²</span>
          <b>1 260 €</b>
          <span>Монтаж</span>
          <b>940 €</b>
          <span>Фуга и лепило</span>
          <b>200 €</b>
        </div>
        <div className="wms-total">
          <span className="mono">Платено</span>
          <span className="wms-bar">
            <i />
          </span>
          <b className="mono">2 400 €</b>
        </div>
      </div>
    );
  }
  if (kind === "team") {
    return (
      <div className="wms wms-team">
        <div className="wms-cols mono">
          <span>Предстои</span>
          <span>В работа</span>
          <span>Готово</span>
        </div>
        <div className="wms-board">
          <span className="wms-card">Боя</span>
          <span className="wms-card">
            <i className="wms-av">М</i>Фаянс
          </span>
          <span className="wms-card done">Демонтаж</span>
          <span className="wms-card wms-move">
            <i className="wms-av">И</i>Плот
          </span>
        </div>
        <div className="wms-stage">
          <span className="wms-seg on" />
          <span className="wms-seg fill" />
          <span className="wms-seg" />
          <span className="mono">Етап 2 от 3 приет</span>
        </div>
      </div>
    );
  }
  if (kind === "contract") {
    return (
      <div className="wms wms-contract">
        <div className="wms-head">
          <span>Абонамент</span>
          <b className="mono">120 € / месец</b>
        </div>
        <div className="wms-months">
          {months.map((m, i) => (
            <span
              key={i}
              className={i < 3 ? "paid" : i === 3 ? "due" : undefined}
              style={{ "--i": i } as React.CSSProperties}
            >
              <i />
              <small className="mono">{m}</small>
            </span>
          ))}
        </div>
        <div className="wms-foot mono">
          <span>Платени 3 от 12</span>
          <span className="due-t">Април чака</span>
        </div>
      </div>
    );
  }
  return (
    <div className="wms wms-phone">
      <div className="wms-head">
        <span>Обаждане с Мария</span>
        <span className="mono">04:12</span>
      </div>
      <div className="wms-wave">
        {callWave.map((h, i) => (
          <i key={i} style={{ "--h": h, "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <div className="wms-note">
        <span>Записа: договорено устно, 2 400 €</span>
        <span className="wms-stamp mono">Договорено</span>
      </div>
    </div>
  );
}

function StartButtons({ className = "btn p" }: { className?: string }) {
  return (
    <>
      <Link href="/app" className={`mf-when-in ${className}`}>
        Към проектите <ArrowRight className="size-4" />
      </Link>
      <Link
        href="/sign-up"
        prefetch={false}
        className={`mf-when-out ${className}`}
      >
        Започни безплатно <ArrowRight className="size-4" />
      </Link>
    </>
  );
}

function SectionHead({
  num,
  title,
  text,
  className = "",
}: {
  num: string;
  title: string;
  text?: string;
  className?: string;
}) {
  return (
    <div className={`g12 sh ${className}`}>
      <div className="num lbl">{num}</div>
      <h2 className="rv">{title}</h2>
      {text ? <p className="rv">{text}</p> : null}
    </div>
  );
}

export function Landing() {
  return (
    <main className="ys">
      <LandingEffects />
      <SiteNav links={navLinks} />

      <header className="hero">
        <div className="g12 hgrid">
          <div className="hl">
            <div className="lbl">
              <i />
              Проекти · Етапи · Плащания
            </div>
            <h1 className="h1">
              <span className="ln">
                <span>Водиш проекта.</span>
              </span>
              <span className="ln">
                <span className="da">Клиентът потвърждава.</span>
              </span>
            </h1>
            <p className="lead">
              Етапите, сроковете, задачите и плащанията на всеки проект са на
              едно място. Клиентът получава личен линк и от телефона си одобрява
              договорката, всяка промяна и всеки завършен етап.
            </p>
            <div className="ctas" id="hero-cta">
              <StartButtons />
              <a className="btn" href="#kak-raboti">
                Как работи
              </a>
            </div>
            <div className="proof mono">
              <span>Безплатно, докато сме в бета</span>
              <span>Без банкова карта</span>
              <span>Без регистрация за клиента</span>
            </div>
          </div>
          <div className="hc">
            <HeroDeck />
          </div>
        </div>
        <div className="base mono">
          <b>Подходящ за</b>
          <div className="mq" aria-hidden="true">
            {[...trades, ...trades].map((trade, index) => (
              <span key={index}>{trade}</span>
            ))}
          </div>
        </div>
      </header>

      <section id="problem">
        <SectionHead
          className="first"
          num="01 / Проблемът"
          title="Един проект, пет места."
          text="Уговорките са във Viber, плащанията в тетрадка, сроковете в главата ти. Когато нещо се обърка, всеки помни различно."
        />
        <div className="pad">
          <div className="scat">
            {scattered.map(([where, what, quote], index) => (
              <div
                className="rv"
                key={where}
                style={{ transitionDelay: `${index * 80}ms` }}
              >
                <span className="lbl">{where}</span>
                <h3>{what}</h3>
                <p>{quote}</p>
              </div>
            ))}
          </div>
          <div className="scat-to lbl rv">В Pakto</div>
          <div className="scat-one rv">
            <b>Кухня, ул. Шипка 9</b>
            <span>Договорено 8 474 €</span>
            <span>Платено 2 542 €</span>
            <span>Етап 2 от 3 · срок 23.12</span>
            <span className="stamp">Всяко решение е потвърдено</span>
          </div>
        </div>
      </section>

      <section id="kak-raboti" className="sec">
        <SectionHead
          className="short"
          num="02 / Как работи"
          title="От разговора до плащането."
          text="Горе е какво правиш ти и екипът, долу какво прави клиентът. Синьото е мястото, където клиентът потвърждава."
        />
        <div className="pad">
          <div className="lanes" data-progress>
            <div className="ln-fill" aria-hidden="true">
              <i />
            </div>
            <div className="ln-head ln-corner" />
            {lanes.map(({ step }, index) => (
              <div
                className="ln-head"
                key={step}
                style={{ "--c": index } as React.CSSProperties}
              >
                <span className="mono">0{index + 1}</span> {step}
              </div>
            ))}
            <div className="ln-who lbl">Ти и екипът</div>
            {lanes.map(({ step, you }, index) => (
              <div
                className="ln-cell ln-you rv"
                key={step}
                style={
                  {
                    "--c": index,
                    transitionDelay: `${index * 120}ms`,
                  } as React.CSSProperties
                }
              >
                <div className="ln-card">
                  <b>{you[0]}</b>
                  <span>{you[1]}</span>
                </div>
              </div>
            ))}
            <div className="ln-who lbl">Клиентът</div>
            {lanes.map((lane, index) => (
              <div
                className="ln-cell ln-cli rv"
                key={lane.step}
                style={
                  {
                    "--c": index,
                    transitionDelay: `${300 + index * 120}ms`,
                  } as React.CSSProperties
                }
              >
                {lane.client ? (
                  <div className="ln-card c">
                    <b>{lane.client[0]}</b>
                    <span>{lane.client[1]}</span>
                  </div>
                ) : (
                  <span className="ln-note mono">{lane.note}</span>
                )}
              </div>
            ))}
          </div>
          <ProcessVideo />
        </div>
      </section>

      <section id="upravlenie" className="sec">
        <SectionHead
          num="03 / Управление"
          title="Целият проект на един екран."
          text="Кой проект чака клиента, кой закъснява и колко пари предстоят. Всеки от екипа вижда своите задачи за деня."
        />
        <div className="pad">
          <div className="bento rv">
            <div className="bt bt-board">
              <h3>Табло</h3>
              <p>Всички проекти със статус, етап и срок.</p>
              <div className="bt-rows">
                {(
                  [
                    ["Кухня, ул. Шипка 9", "етап 2 от 3", "b", "чака клиента"],
                    ["Баня, Лозенец", "етап 3 от 3", "late", "закъснява"],
                    ["Сайт, Алфа ЕООД", "абонамент", "ok", "платен"],
                    ["Сватба, 14 юни", "етап 1 от 3", "w", "поискана промяна"],
                  ] as const
                ).map(([name, stage, tone, tag]) => (
                  <div className="bt-r" key={name}>
                    <b>{name}</b>
                    <span className="mono">{stage}</span>
                    <span className={`tag ${tone}`}>{tag}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bt bt-today">
              <h3>Днес</h3>
              <p>Задачите на всеки, подредени по проекти.</p>
              <ul>
                {(
                  [
                    ["И", "Монтаж на плот", "9:00"],
                    ["П", "Мерки, баня", "11:30"],
                    ["В", "Демонтаж, Младост", "14:00"],
                  ] as const
                ).map(([who, task, time], index) => (
                  <li
                    key={task}
                    style={{ "--i": index } as React.CSSProperties}
                  >
                    <i className="av">{who}</i>
                    <span>{task}</span>
                    <span className="mono">{time}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bt bt-due">
              <h3>Срокове</h3>
              <p>Закъснението се вижда веднага.</p>
              <ul>
                <li>
                  <span>Етап 3 · Баня</span>
                  <b className="late">−2 дни</b>
                </li>
                <li>
                  <span>Етап 2 · Кухня</span>
                  <b>3 дни</b>
                </li>
                <li>
                  <span>Етап 1 · Сватба</span>
                  <b>12 дни</b>
                </li>
              </ul>
            </div>
            <div className="bt bt-pay">
              <h3>Плащания</h3>
              <p>Вноска за всеки приет етап.</p>
              <div className="bt-meter" aria-hidden="true">
                <i />
                <u />
              </div>
              <ul>
                <li>
                  <span>Получени</span>
                  <b>7 502 €</b>
                </li>
                <li className="due">
                  <span>Дължими</span>
                  <b>3 400 €</b>
                </li>
              </ul>
            </div>
            <div className="bt bt-team">
              <h3>Екип и роли</h3>
              <p>Кой вижда финансите и кой може да праща към клиента.</p>
              <ul>
                <li>
                  <span>
                    <i className="av">М</i>Митко
                  </span>
                  <span className="tag">собственик</span>
                </li>
                <li>
                  <span>
                    <i className="av">П</i>Петя
                  </span>
                  <span className="tag">координатор</span>
                </li>
                <li>
                  <span>
                    <i className="av">И</i>Иван
                  </span>
                  <span className="tag">специалист</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="klientat" className="sec">
        <SectionHead
          num="04 / Клиентът"
          title="Клиентът казва „да“ от телефона."
          text="Без регистрация и без парола. Клиентът изписва името си и въвежда 6-цифрен код от имейла. Получава разписка с PDF, а ти виждаш кой, кога и коя версия е одобрил."
        />
        <div className="pad">
          <div className="phones">
            {confirmations.map((item, index) => (
              <div
                className="ph-col rv"
                key={item.title}
                style={{ "--i": index } as React.CSSProperties}
              >
                <div className="ph" aria-hidden="true">
                  <span className="lbl">Строй Дизайн · Кухня</span>
                  <b className="ph-t">{item.head}</b>
                  {item.rows.map(([label, value]) => (
                    <div className="ph-r" key={label}>
                      <span>{label}</span>
                      <b>{value}</b>
                    </div>
                  ))}
                  <div className="ph-b">
                    <span className="ph-ask">{item.action}</span>
                    <span className="ph-done">✓ {item.done}</span>
                  </div>
                </div>
                <div className="ph-cap">
                  <span className={`tag${item.optional ? "" : " ghost"}`}>
                    по желание
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="po-tvoya-nachin" className="sec">
        <SectionHead
          className="short"
          num="05 / Твоите правила"
          title="Сам, с екип или по договор."
          text="При регистрация избираш как работиш. Pakto показва само модулите, които ти трябват: Задачи, Каталог, Финанси, Клиентски портал."
        />
        <div className="g12 trust wmodes">
          {workModes.map(({ title, text, art, alt, mods }) => (
            <div className="col rv" key={title}>
              <h4>{title}</h4>
              <p>{text}</p>
              <div className="wm" role="img" aria-label={alt}>
                <WorkModeScene kind={art} />
                <div className="wm-mods mono" aria-hidden="true">
                  {mods}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="rows-list mt-12">
          {workModeWins.map(([title, text], index) => (
            <div className="br ink rv" key={title}>
              <span className="k">5.{index + 1}</span>
              <h3>{title}</h3>
              <p className="d">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <LegalTeaser />

      <ProfitSection num="06 / Оферти" />

      <section id="sigurnost" className="sec">
        <SectionHead
          num="07 / Сигурност"
          title="Договореното остава договорено."
          text="Какво пази теб и клиента ти, ако по-късно някой не помни."
        />
        <div className="g12 trust">
          {trust.map(([, title, text]) => (
            <div className="col rv" key={title}>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <DataSecurity num="08 / Данни" />

      <Pricing num="09 / Цени" />

      <section id="vaprosi" className="sec">
        <SectionHead
          className="short"
          num="10 / Въпроси"
          title="Често задавани въпроси."
        />
        <div className="g12">
          <div className="faq">
            {faqQuestions.map(({ q, a }) => (
              <FaqItem key={q} q={q} a={a} />
            ))}
            <Link href="/faq" className="more">
              Всички въпроси: екип, права, срокове{" "}
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section id="beta" className="final">
        <div className="in">
          <h2>
            Подредено. Потвърдено<span className="opacity-50">.</span>
          </h2>
          <div className="row">
            <p>
              Създай проект за минута и прати линка на клиента. Безплатно по
              време на бетата, без банкова карта.
            </p>
            <div className="flex flex-wrap gap-2">
              <StartButtons className="btn" />
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />

      <MobileCtaBar heroId="hero-cta" finalId="beta" />
    </main>
  );
}
