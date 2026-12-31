import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { faqQuestions } from "./faq";
import { FaqItem } from "./faq-item";
import { HeroStory } from "./hero-story";
import {
  LandingEffects,
  PortalSwitch,
  PriceRise,
  ProjectsBoard,
} from "./landing-islands";
import { LegalTeaser } from "./legal-teaser";
import { MobileCtaBar } from "./mobile-cta-bar";
import { PhoneApp } from "./phone-app";
import { Pricing } from "./pricing";
import { ProcessSides } from "./process-sides";
import { Safe } from "./safe";
import { SiteFooter, SiteNav } from "./site-chrome";
import { SpokenDeals } from "./spoken-deals";
import { Trades } from "./trades";

/*
 * The landing page (styles in src/app/home.css on top of the shared src/app/site.css). The idea: blue is
 * the client's voice, as in the logo. In the hero the client's "да" goes through a whole project, the process
 * splits the page between the firm and the client, and the page ends with the same "да".
 *
 * A Server Component: the page is static and cached, and only hero-story.tsx, spoken-deals.tsx and landing-islands.tsx ship
 * as JavaScript. Both signed-in and visitor buttons are in the HTML, and `mf-when-in` / `mf-when-out` show
 * one set (see `authHintScript`). The demos use made-up projects; every claim about the product describes
 * something it does today.
 */

const navLinks = [
  { href: "#process", label: "Как работи" },
  { href: "#proekti", label: "Проекти" },
  { href: "#telefon", label: "Мобилно приложение" },
  { href: "#ceni", label: "Цени" },
  { href: "#vaprosi", label: "Въпроси" },
  { href: "/advokati", label: "За адвокати" },
];

const guarantees = [
  [
    "Изпратената оферта се заключва.",
    "Никой не може да я промени, дори ти. За всяка промяна правиш нова версия, а старата се пази.",
  ],
  [
    "Клиентът получава разписка.",
    "Щом одобри или откаже, получава PDF по имейл с версията, сумата и часа.",
  ],
  [
    "Клиентът може да възрази.",
    "Ако някой е одобрил вместо него, той го оспорва от разписката, а ти получаваш известие веднага.",
  ],
] as const;

/** What protects the data; the same facts as in /privacy and the questions. */
const security = [
  [
    "Връзката е защитена",
    "Никой по пътя не може да прочете какво си пращате с клиента.",
  ],
  [
    "Всяка нощ правим копие",
    "Пазим го на отделно място, заключено с ключ, който имаме само ние.",
  ],
  ["Паролата си я знаеш само ти", "Дори ние не можем да я видим."],
  [
    "Клиентът потвърждава с код",
    "Получава го на имейла си и важи само веднъж.",
  ],
  [
    "Линкът може да се смени",
    "Ако попадне у грешен човек, пускаш нов и старият спира веднага.",
  ],
  ["Данните са твои", "Можеш да ги изтеглиш или да ги изтриеш, когато решиш."],
] as const;

/** The ways of working a company picks at sign-up. */
const workModes = [
  {
    title: "Работиш сам",
    text: "Клиентът одобрява офертата в портала, а ти виждаш срока и плащането на един екран.",
    art: "solo",
    alt: "Офертата е одобрена от клиента и платена изцяло.",
  },
  {
    title: "Имаш екип",
    text: "Всеки знае какво има да свърши днес, а клиентът приема готовите етапи в портала.",
    art: "team",
    alt: "Задачата на Иван минава в Готово и клиентът приема етап 2 от 3.",
  },
  {
    title: "Имаш подписан договор",
    text: "Договорили сте се на хартия, например за поддръжка с месечна такса. В портала клиентът само гледа какво е свършено и платено.",
    art: "contract",
    alt: "Абонамент 120 € на месец: платени 3 от 12 вноски, април чака.",
  },
  {
    title: "Клиентът не иска линк",
    text: "Работиш без портал. Записваш какво сте се разбрали, кога и за колко, а клиентът не прави нищо.",
    art: "phone",
    alt: "След обаждане с клиента записваш, че сте се договорили устно.",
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

const receipt = [
  ["Проект", "Кухня, ул. Шипка 9"],
  ["Одобрил", "Георги Иванов"],
  ["Версия", "2"],
  ["Дата", "20.11.2026"],
  ["Час", "14:32:07"],
  ["Потвърдено с", "код от имейла"],
  ["Отпечатък", "9f2c 41d8 07be a35c"],
];

/** The receipt both sides get. */
function Receipt() {
  return (
    <figure className="receipt">
      <figcaption>
        <span>Студио Линия</span>
        <span>Пример</span>
      </figcaption>
      <div className="receipt-sum">
        <span>Одобрено</span>
        <b className="num">8 474 €</b>
      </div>
      <dl>
        {receipt.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className={name === "Отпечатък" ? "mono" : "num"}>{value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

function ClosingLine() {
  return (
    <div className="close-line">
      <h2>
        <span>Запиши следващото</span>{" "}
        <span className="close-yes">
          „да“<i>.</i>
        </span>
      </h2>
      <p>
        Създай проект, направи оферта и я прати на клиента. Безплатно, докато
        сме в бета, без банкова карта.
      </p>
    </div>
  );
}

export function Landing() {
  return (
    <main className="ys home">
      <LandingEffects />
      <SiteNav links={navLinks} />

      <HeroStory
        start={
          <div id="hero-cta">
            <StartButtons />
          </div>
        }
        finish={<StartButtons />}
      />

      <SpokenDeals />

      <Trades />

      <section id="process" className="process">
        <div className="pad top">
          <h2>От офертата до последното плащане.</h2>
          <p>
            Така минава един проект: какво правиш ти и какво прави клиентът.
            Всяка стъпка се записва с дата и час.
          </p>
        </div>
        <ProcessSides />
      </section>

      <section id="proekti" className="projects pad">
        <div className="top">
          <h2>Виждаш кой чака и кой закъснява.</h2>
          <p>
            За всеки проект: етапът, срокът, екипът и колко пари още имаш да
            получиш.
          </p>
        </div>
        <ProjectsBoard />
        <p className="projects-team">
          Екипът работи по версията, която клиентът е одобрил. Ти решаваш кой от
          служителите вижда парите и кой праща оферти.
        </p>
      </section>

      <section id="nachini" className="ways pad">
        <div className="ways-top">
          <div>
            <h2>Клиентският портал е по избор.</h2>
            <p>
              Включваш го за проектите, в които искаш клиентът да участва.
              Останалите ги виждате само ти и екипът ти.
            </p>
          </div>
          <PortalSwitch />
        </div>
        <p className="ways-lead">
          Според това как работиш, клиентът одобрява, само гледа или не участва.
        </p>
        <div className="wmodes ways-list">
          {workModes.map(({ title, text, art, alt }) => (
            <div className="rv" key={title}>
              <div className="wm" role="img" aria-label={alt}>
                <WorkModeScene kind={art} />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pechalba" className="profit2 pad">
        <div>
          <h2>Доставчикът вдигна цената.</h2>
          <p>
            Ако купуваш материали или стока за проектите си, качваш новия
            ценоразпис и виждаш по кои изпратени оферти вече печелиш по-малко и
            с колко.
          </p>
          <p>
            С един бутон подготвяш нова версия, преглеждаш я и я пращаш.
            Клиентът вижда новата си цена, но не и на колко купуваш ти.
          </p>
        </div>
        <PriceRise />
      </section>

      <section className="kept pad">
        <Receipt />
        <div>
          <h2>Договореното остава договорено.</h2>
          <ul>
            {guarantees.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="sigurnost" className="secure pad">
        <div className="secure-top">
          <div>
            <h2>Данните ти са защитени.</h2>
            <p>
              Клиентът вижда своята оферта, етапите и плащанията. Бележките и
              печалбата ти остават само за теб. Ти решаваш и какво вижда всеки
              служител.
            </p>
          </div>
          <Safe />
        </div>
        <ul className="secure-facts">
          {security.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <PhoneApp />

      <LegalTeaser />

      <Pricing num="" compact />

      <section id="vaprosi" className="asked pad">
        <h2>Въпроси</h2>
        <div>
          {faqQuestions.map(({ q, a }) => (
            <FaqItem key={q} q={q} a={a} />
          ))}
          <Link href="/faq" className="more">
            Всички въпроси: екип, права, срокове{" "}
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </section>

      <section id="beta" className="close pad">
        <ClosingLine />
        <StartButtons className="btn" />
      </section>

      <SiteFooter />

      <MobileCtaBar
        heroId="hero-cta"
        finalId="beta"
        quietIds={["hero-story"]}
      />
    </main>
  );
}
