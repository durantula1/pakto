import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import {
  BeforeAfter,
  BenefitsTabs,
  HeroStage,
  LandingEffects,
  ProcessTrack,
  ProjectsBoard,
} from "./landing-islands";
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
 */

const navLinks = [
  { href: "#process", label: "Процес" },
  { href: "#po-tvoya-nachin", label: "Твоите правила" },
  { href: "#proekti", label: "Проекти" },
  { href: "#polzi", label: "Ползи" },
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

const steps = [
  {
    title: "Проект",
    text: "Клиент, етапи, срокове и екип. Всичко по проекта на един екран, от телефона на място или от офиса.",
    head: ["Кухня, ул. Шипка 9", "активен", "b"],
    rows: [
      ["Клиент", "Г. Иванов"],
      ["Етапи", "3"],
      ["Срок", "12.12.2026"],
      ["Екип", "Иван, Петя, Вл."],
    ],
  },
  {
    title: "Оферта",
    text: "Позиции от твоя каталог, количества, отстъпка и ДДС. При изпращане версията се заключва и вече не може да се промени.",
    head: ["Оферта v1", "заключена", ""],
    rows: [
      ["Шкафове, 4,2 л.м.", "5 460 €"],
      ["Плот кварц, 4,2 л.м.", "1 974 €"],
      ["Монтаж", "720 €"],
      ["Общо", "8 154 €", "b"],
    ],
  },
  {
    title: "Промяна",
    text: "Клиентът пише какво иска, ти правиш v2. Pakto показва разликите ред по ред, за да няма изненади.",
    head: ["v1 → v2", "чака клиента", "w"],
    rows: [
      ["+ Осветление под шкафовете", "+540 €"],
      ["Плот кварц → гранит", "−220 €"],
      ["Разлика", "+320 €", "b"],
    ],
  },
  {
    title: "Одобрение",
    text: "Клиентът изписва името си и въвежда 6-цифрен код от имейла. Ако сте се разбрали на хартия, ти отбелязваш „договорено“. И в двата случая се записва кой, кога и коя версия, а плащанията по етапи се създават автоматично.",
    head: ["v2 · 8 474 €", "одобрена", "ok"],
    rows: [
      ["Одобрил", "Г. Иванов"],
      ["Кога", "20.11 · 14:32"],
      ["Аванс 30%", "2 542 €"],
    ],
  },
] as const;

const features = [
  [
    "Проекти и етапи",
    "Етапи, срокове и закъснения, с оферта или без. Клиентът приема всеки готов етап в портала, а работата се следи отделно от одобрението на офертата.",
  ],
  [
    "Оферти с версии",
    "Каталог с цени, отстъпки и ДДС. Изпратената версия никога не се променя.",
  ],
  [
    "Поскъпнал материал? Виждаш го в офертите",
    "Записваш на каква цена купуваш. Когато доставчикът я вдигне, виждаш с колко по-малко ще спечелиш и пращаш нова версия.",
  ],
  [
    "Промени с одобрение",
    "Допълнителната работа започва чак след „да“ от клиента. Разликите са видими ред по ред.",
  ],
  [
    "Плащания по етапи",
    "Аванс, междинни и окончателно плащане или месечен абонамент. Вноската за етап става дължима, щом клиентът го приеме. Клиентът отбелязва „Платих“, ти потвърждаваш.",
  ],
  [
    "Екип, роли и задачи",
    "Задачи по етапи и изглед „Днес“ за целия екип. Собственик, координатор и специалист с отделни права за финансите, плащанията и изпращането към клиента.",
  ],
  [
    "PDF и история",
    "PDF с твоето лого и пълна история на решенията по проекта.",
  ],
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
        <HeroStage>
          <p className="lead">
            Pakto води проекта от първата оферта до последното плащане. Клиентът
            одобрява офертата, всяка промяна и всеки готов етап от телефона си,
            без регистрация. Всяко решение остава записано с версия, дата и час.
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

      <section id="problem">
        <SectionHead
          className="first"
          num="01 / Проблемът"
          title="Устните уговорки ти струват пари."
          text="Всяко „нали се разбрахме“ в Pakto става запис с цена, срок и дата."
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
      </section>

      <section id="red" className="sec tight">
        <SectionHead
          num="02 / Преди и след"
          title="Край на ровенето във Viber."
          text="Уговорки, снимки и цени са разпилени по чатове, SMS и бележки. Превключи, за да видиш същия проект в Pakto."
        />
        <div className="g12">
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
          num="03 / Процес"
          title="Четири стъпки до „да“."
          text="От проекта до одобрението и плащанията, без да излизаш от Pakto."
        />
        <ProcessTrack>
          {steps.map((step, index) => (
            <div className="panel" key={step.title}>
              <div>
                <div className="big">0{index + 1}</div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
              <div className="ui" aria-hidden="true">
                <div className="uh">
                  <b>{step.head[0]}</b>
                  <span className={`tag ${step.head[2]}`}>{step.head[1]}</span>
                </div>
                {step.rows.map((row) => (
                  <div className="ur" key={row[0]}>
                    {row[2] ? <b>{row[0]}</b> : <span>{row[0]}</span>}
                    {row[2] ? <b>{row[1]}</b> : <span>{row[1]}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </ProcessTrack>
        <div className="pad">
          <ProcessVideo />
        </div>
      </section>

      <section id="po-tvoya-nachin" className="sec">
        <SectionHead
          className="short"
          num="04 / По твоите правила"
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
        <div className="rows-list mt-12">
          {workModeWins.map(([title, text], index) => (
            <div className="br ink rv" key={title}>
              <span className="k">4.{index + 1}</span>
              <h3>{title}</h3>
              <p className="d">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="proekti" className="sec">
        <SectionHead
          num="05 / Проекти"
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
          className="!pb-10"
          num="06 / Ползи"
          title="Плащат ти за всяка свършена работа."
          text="По-малко обаждания, по-малко спорове и клиенти, които те препоръчват."
        />
        <BenefitsTabs />
      </section>

      <ProfitSection num="07 / Печалба" />

      <section id="funkcii" className="sec">
        <SectionHead
          num="08 / Функции"
          title="Всичко от офертата до последното плащане."
          text="Включваш само модулите, които ти трябват: Задачи, Каталог, Финанси, Клиентски портал."
        />
        <div className="rows-list">
          {features.map(([title, text], index) => (
            <div className="br ink rv" key={title}>
              <span className="k">8.{index + 1}</span>
              <h3>{title}</h3>
              <p className="d">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="sigurnost" className="sec">
        <SectionHead
          num="09 / Сигурност"
          title="Договореното остава договорено."
          text="Какво пази теб и клиента ти, ако някой по-късно не помни."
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

      <DataSecurity />

      <Pricing num="11 / Цени" />

      <section id="vaprosi" className="sec">
        <SectionHead
          className="short"
          num="12 / Въпроси"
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
