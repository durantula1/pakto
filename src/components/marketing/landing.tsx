import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { faqQuestions } from "./faq";
import { FaqItem } from "./faq-item";
import { HeroOffer } from "./hero-offer";
import {
  ClosingLine,
  LandingEffects,
  PortalSwitch,
  PriceRise,
  ProjectsBoard,
  Receipt,
} from "./landing-islands";
import { LegalTeaser } from "./legal-bento";
import { MobileCtaBar } from "./mobile-cta-bar";
import { PaperScene } from "./paper-scene";
import { Pricing } from "./pricing";
import { ProcessSides } from "./process-sides";
import { Safe } from "./safe";
import { SiteFooter, SiteNav } from "./site-chrome";
import { Trades } from "./trades";

/*
 * The landing page (styles in src/app/home.css on top of the shared src/app/site.css). The idea: blue is
 * the client's voice, as in the logo. The visitor answers a sample offer in the hero, the process splits
 * the page between the firm and the client, and the end of the page remembers the visitor's "да".
 *
 * A Server Component: the page is static and cached, and only hero-offer.tsx and landing-islands.tsx ship
 * as JavaScript. Both signed-in and visitor buttons are in the HTML, and `mf-when-in` / `mf-when-out` show
 * one set (see `authHintScript`). The demos use made-up projects; every claim about the product describes
 * something it does today.
 */

const navLinks = [
  { href: "#process", label: "Как работи" },
  { href: "#proekti", label: "Проекти" },
  { href: "#ceni", label: "Цени" },
  { href: "#vaprosi", label: "Въпроси" },
  { href: "/advokati", label: "За адвокати" },
];

/** What people say, and what Pakto has on record instead. */
const phrases = [
  ["„Нали се разбрахме?“", "Версия 2, одобрена на 20.11 в 14:32"],
  ["„Не помня такава цена.“", "8 474 €, изпратена и заключена"],
  ["„Това не беше в офертата.“", "Промяна 3, +540 €, одобрена"],
  ["„Кога ще е готово?“", "Етап 2 от 3, срок 12.12"],
] as const;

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

/** The same sample project for the company and for its client; `null` is what the client never gets. */
const views: [string, string, string | null][] = [
  ["Оферта", "8 474 €", "8 474 €"],
  ["Етапи", "2 от 3 готови", "2 от 3 готови"],
  ["Платено", "5 932 €", "5 932 €"],
  ["Бележка", "Плотът идва в петък", null],
  ["Печалба", "1 860 €", null],
];

/** What protects the data; the same facts as in /privacy and the questions. */
const security = [
  [
    "Връзката е криптирана",
    "Всичко между теб, клиента и Pakto се предава криптирано.",
  ],
  ["Всяка нощ правим копие", "Криптираме го и го пазим на отделно място."],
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
    text: "Имаш оферта, срок и плащане на един екран. Задачите и каталога включваш, когато ти потрябват.",
    art: "solo",
    alt: "Офертата е одобрена от клиента и платена изцяло.",
  },
  {
    title: "Имаш екип",
    text: "Всеки знае какво има да свърши днес, а клиентът приема готовите етапи от телефона си.",
    art: "team",
    alt: "Задачата на Иван минава в Готово и клиентът приема етап 2 от 3.",
  },
  {
    title: "Имаш подписан договор",
    text: "Отбелязваш, че всичко е договорено, и следиш етапите, вноските и месечния абонамент.",
    art: "contract",
    alt: "Абонамент 120 € на месец: платени 3 от 12 вноски, април чака.",
  },
  {
    title: "Клиентът не иска линк",
    text: "Разбрахте се по телефона? Записваш какво, кога и за колко. Клиентът не прави нищо.",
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

export function Landing() {
  return (
    <main className="ys home">
      <LandingEffects />
      <SiteNav links={navLinks} />

      <HeroOffer>
        <p className="hero2-lead">
          Води всеки проект на едно място: оферти, етапи, срокове, екип и
          плащания. Когато искаш, клиентът потвърждава от телефона си, без
          регистрация.
        </p>
        <div className="hero2-ctas" id="hero-cta">
          <StartButtons className="btn hero2-main" />
          <a className="btn hero2-second" href="#proba">
            Пробвай като клиент
          </a>
        </div>
        <p className="hero2-note">
          Безплатно, докато сме в бета. Без банкова карта.
        </p>
      </HeroOffer>

      <section id="problem">
        <div className="mess" data-scene>
          <div className="mess-stage pad">
            <PaperScene kind="said" />
            <h2>Устните уговорки ти струват пари.</h2>
            <div className="mess-text">
              <p className="mess-before">
                Цената е някъде в чата, промяната е казана по телефона, а срока
                всеки го помни различно.
              </p>
              <p className="mess-after">
                В Pakto всяка уговорка е записана: с цена, дата и „да“ от
                клиента.
              </p>
            </div>
            <dl>
              {phrases.map(([quote, record]) => (
                <div key={quote}>
                  <dt>{quote}</dt>
                  <dd>{record}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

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
          <h2>Всички проекти на едно място.</h2>
          <p>
            Виждаш кой чака клиента, кой закъснява и колко пари още имаш да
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
            Качваш новия му ценоразпис и виждаш по кои изпратени оферти вече
            печелиш по-малко и с колко.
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
        <table className="views">
          <caption className="sr-only">
            Един и същ проект, видян от теб и от клиента
          </caption>
          <thead>
            <tr>
              <td />
              <th scope="col">Ти виждаш</th>
              <th scope="col">Клиентът вижда</th>
            </tr>
          </thead>
          <tbody>
            {views.map(([name, mine, theirs]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{mine}</td>
                <td>
                  {theirs ?? (
                    <>
                      <span className="views-bar" aria-hidden="true" />
                      <span className="sr-only">Не го вижда</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="secure-facts">
          {security.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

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

      <MobileCtaBar heroId="hero-cta" finalId="beta" quietIds={["proba"]} />
    </main>
  );
}
