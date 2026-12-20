import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import {
  BeforeAfter,
  HeroStage,
  LandingEffects,
  ProjectsBoard,
} from "./landing-islands";
import { DataSecurity } from "./data-security";
import { faqQuestions } from "./faq";
import { FaqItem } from "./faq-item";
import { MobileCtaBar } from "./mobile-cta-bar";
import { ProcessVideo } from "./process-video";
import { LegalTeaser } from "./legal-bento";
import { Pricing } from "./pricing";
import { ProcessDuo } from "./process-duo";
import { ProfitSection } from "./profit-section";
import { SiteFooter, SiteNav } from "./site-chrome";

/*
 * The landing page in the "Ясно" design (styles in src/app/site.css). A Server Component: the page is
 * static and cached, and only the interactive parts in landing-islands.tsx ship as JavaScript. Both
 * signed-in and visitor buttons are in the HTML, and `mf-when-in` / `mf-when-out` show one set (see
 * `authHintScript`). The demos below use made-up projects; every claim about the product describes
 * something it does today. No prices while Pakto is in beta.
 */

const navLinks = [
  { href: "#process", label: "Как работи" },
  { href: "#proekti", label: "Проекти" },
  { href: "#ceni", label: "Цени" },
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

const phrases = [
  ["„Нали се разбрахме?“", "→ одобрена v2 · 20.11 14:32"],
  ["„Не помня такава цена.“", "→ изпратена версия · не може да се промени"],
  ["„Това не беше в офертата.“", "→ промяна №3 · +540 € · одобрена"],
  ["„Кога ще е готово?“", "→ етап 2 от 3 · срок 12.12"],
] as const;

/** "Ползи и функции": what the firm gets (title), then how Pakto does it. */
const benefits = [
  [
    "Пари",
    "Допълнителната работа се плаща.",
    "Клиентът одобрява всяка промяна с цена и срок, преди работата по нея да започне. Разликите спрямо предишната версия се виждат ред по ред.",
  ],
  [
    "Плащания",
    "Знаеш колко ти дължат.",
    "Аванс, междинни и окончателно плащане или месечен абонамент. Вноската за етап става дължима, щом клиентът приеме етапа.",
  ],
  [
    "Оферти",
    "Изпратената оферта не се променя.",
    "Позиции от твоя каталог, отстъпки и ДДС. За всяка промяна правиш нова версия, а старата остава в историята.",
  ],
  [
    "Време",
    "По\u2011малко обаждания.",
    "Клиентът вижда офертата, етапите и плащанията в портала и избира материали от снимки. Ти получаваш известие, когато има нужда от теб.",
  ],
  [
    "Екип",
    "Всички работят по една версия.",
    "Задачи по етапи и отделни права за собственик, координатор и специалист: кой вижда финансите и кой праща към клиента.",
  ],
  [
    "Имидж",
    "Изглеждаш като голяма фирма.",
    "PDF с твоето лого и личен портал за всеки клиент.",
  ],
] as const;

/** "Как го ползваш": the demo projects for the firm-only column, and what the client does once invited. */
const ownProjects = [
  ["Кухня, ул. Шипка 9", "Иван, Петя", 66, "ok", "в срок", "12.12"],
  ["Нов сайт за хотел", "Мира, Стоян", 25, "ok", "в срок", "15.01"],
  ["Баня, ж.к. Лозенец", "Влади", 90, "late", "закъснява", "18.11"],
] as const;

const clientSteps = [
  "Вижда офертата и я одобрява с името си и код от имейла.",
  "Иска промяна, а ти пращаш нова версия с разликите ред по ред.",
  "Приема всеки готов етап и вижда какво е платено.",
  "След всяко решение получава разписка по имейл.",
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
        <HeroStage>
          <p className="lead">
            Pakto води проектите ти: етапи, срокове, екип и плащания. Когато
            искаш, клиентът потвърждава офертата, всяка промяна и всеки готов
            етап от телефона си, без регистрация.
          </p>
          <div className="ctas" id="hero-cta">
            <StartButtons />
            <a className="btn" href="#process">
              Как работи
            </a>
          </div>
          <div className="proof mono">
            <span>Безплатно, докато сме в бета</span>
            <span>Без банкова карта</span>
            <span>Без регистрация за клиента</span>
          </div>
        </HeroStage>
        <div className="base mono">
          <b>Подходящ за</b>
          <div className="mq" aria-hidden="true">
            {[...trades, ...trades].map((trade, index) => (
              <span key={index}>{trade}</span>
            ))}
          </div>
        </div>
      </header>

      <section id="nachini" className="sec tight">
        <SectionHead
          className="short"
          num="Как го ползваш"
          title="Клиентският портал е по избор."
          text="Pakto е мястото за всички твои проекти. Портала за клиента включваш само там, където ти трябва."
        />
        <div className="modes">
          <div className="md rv">
            <span className="lbl">Вътре във фирмата</span>
            <h3>Всички проекти пред очите ти.</h3>
            <p>
              Етапи, срокове, задачи и плащания. Виждаш какво закъснява, без да
              звъниш на никого.
            </p>
            <div className="mini" aria-hidden="true">
              {ownProjects.map(([name, team, done, tone, status, due]) => (
                <div className="mr" key={name}>
                  <div>
                    <b>{name}</b>
                    <small>{team}</small>
                  </div>
                  <div className={tone === "late" ? "sb late" : "sb"}>
                    <i style={{ "--w": `${done}%` } as React.CSSProperties} />
                  </div>
                  <span className={`tag ${tone}`}>{status}</span>
                  <span className="mono">{due}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="md rv">
            <span className="lbl">Когато включиш клиента</span>
            <h3>Клиентът получава личен линк.</h3>
            <p>Отваря го от телефона, без регистрация и без парола. Оттам:</p>
            <ol className="mini">
              {clientSteps.map((step, index) => (
                <li className="ck" key={step}>
                  <i aria-hidden="true">{index + 1}</i>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <p className="mix mono">Решаваш за всеки проект поотделно.</p>
      </section>

      <section id="problem">
        <SectionHead
          className="first"
          num="01 / Проблемът"
          title="Устните уговорки ти струват пари."
          text="Всяко „нали се разбрахме“ в Pakto става запис с цена, срок и дата. Превключи, за да видиш един и същи проект без Pakto и с него."
        />
        <div className="g12 strike">
          {phrases.map(([quote, record]) => (
            <div className="phr" key={quote}>
              <span className="t">
                <span>{quote}</span>
              </span>
              <span className="r">{record}</span>
            </div>
          ))}
        </div>
        <div className="g12 ba-wrap">
          <BeforeAfter />
          <div className="ba-cap">
            <div>
              <b>Без Pakto</b>Всеки помни различна версия. Последната цена е
              някъде в чата.
            </div>
            <div>
              <b>С Pakto</b>Една история, която ти, клиентът и екипът виждате
              еднакво.
            </div>
          </div>
        </div>
      </section>

      <section id="process" className="sec tight">
        <SectionHead
          className="short"
          num="02 / Как работи"
          title="Ти пращаш. Клиентът казва „да“."
          text="Скролни и виж един проект от двете страни: вляво си ти в Pakto, вдясно е телефонът на клиента."
        />
        <ProcessDuo />
        <div className="pad">
          <ProcessVideo />
        </div>
      </section>

      <section id="po-tvoya-nachin" className="sec">
        <SectionHead
          className="short"
          num="03 / По твоите правила"
          title="Твоята фирма, твоите правила."
          text="Не всеки проект започва с оферта и не всеки клиент иска линк. Pakto се нагажда към теб."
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
      </section>

      <section id="proekti" className="sec">
        <SectionHead
          num="04 / Проекти"
          title="Всички проекти на едно място."
          text="Кое чака клиента, кое закъснява, кое е платено. Избери филтър или отвори проект."
        />
        <div className="pad rv">
          <ProjectsBoard />
          <div className="psum">
            <div>
              <b>5</b>
              <span>проекта на таблото</span>
            </div>
            <div>
              <b>57 494 €</b>
              <span>одобрени оферти</span>
            </div>
            <div>
              <b>37 696 €</b>
              <span>получени плащания</span>
            </div>
            <div>
              <b>2</b>
              <span>чакат клиента</span>
            </div>
          </div>
        </div>
      </section>

      <LegalTeaser />

      <section id="polzi" className="sec">
        <SectionHead
          num="05 / Ползи и функции"
          title="Плащат ти за всяка свършена работа."
          text="Включваш само модулите, които ти трябват: Задачи, Каталог, Финанси, Клиентски портал."
        />
        <div className="bl rows-list">
          {benefits.map(([key, title, text], index) => (
            <div
              className="br blue rv"
              key={key}
              style={{ "--i": index } as React.CSSProperties}
            >
              <span className="k">{key}</span>
              <h3>{title}</h3>
              <p className="d">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <ProfitSection num="06 / Печалба" />

      <DataSecurity num="07 / Сигурност" />

      <Pricing num="08 / Цени" compact />

      <section id="vaprosi" className="sec">
        <SectionHead
          className="short"
          num="09 / Въпроси"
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
            Записано<span className="opacity-50">.</span>
          </h2>
          <div className="row">
            <p>
              Следващото „да“ от клиент ще бъде записано с дата, час и версия.
              Безплатно по време на бетата, без банкова карта.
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
