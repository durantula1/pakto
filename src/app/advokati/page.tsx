import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";
import "./law.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import { LegalBento } from "@/components/marketing/legal-bento";
import { LegalProblems } from "@/components/marketing/legal-problems";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { PaperScene } from "@/components/marketing/paper-scene";
import { Pricing } from "@/components/marketing/pricing";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";

export const metadata: Metadata = {
  title: "Pakto за адвокатски кантори",
  description:
    "Календар със заседания и срокове, напомняния по имейл, досие и файлове за всяко дело и личен линк за клиента. Безплатно, докато сме в бета.",
  alternates: { canonical: "/advokati" },
};

/**
 * The landing page for law firms (plan 01.12.2026, mockup legal/src/advokati.html). It speaks to the
 * reader as "Вие" and names only what the product does today.
 */
const secrecy: [string, string, string][] = [
  [
    "01",
    "Колегите виждат само своите дела",
    "Всеки адвокат и сътрудник вижда делата, до които сте му дали достъп.",
  ],
  [
    "02",
    "Клиентът вижда само своето дело",
    "И само това, което сте му споделили. Линкът е личен и можете да го спрете по всяко време.",
  ],
  [
    "03",
    "Файловете не са публични",
    "Документ се отваря само от човек с достъп до делото. Препратеният линк не отваря нищо.",
  ],
];

/** The same one-month term as in the hero's email. */
const term = [
  ["10.11", "Връчване. Срокът за отговор е 1 месец."],
  ["03.12", "Имейл до отговорника, 1 седмица преди."],
  ["09.12", "Втори имейл, 1 ден преди."],
  ["10.12", "Последният ден за отговора."],
] as const;

const navLinks = [
  { href: "/", label: "Начало" },
  { href: "#problem", label: "Проблемът" },
  { href: "#vazmozhnosti", label: "Възможности" },
  { href: "#klientat", label: "Клиентът" },
  { href: "#taina", label: "Тайна" },
  { href: "#ceni", label: "Цени" },
  { href: "/faq", label: "Въпроси" },
];

function Rows({
  rows,
  label,
}: {
  rows: [string, string, string][];
  label: string;
}) {
  return (
    <div className="bl rows-list" role="list" aria-label={label}>
      {rows.map(([key, title, text]) => (
        <div className="br blue" role="listitem" key={title}>
          <span className="k">{key}</span>
          <h3>{title}</h3>
          <p className="d">{text}</p>
        </div>
      ))}
    </div>
  );
}

function Head({
  num,
  title,
  text,
}: {
  num: string;
  title: string;
  text: string;
}) {
  return (
    <div className="g12 sh">
      <div className="num lbl">{num}</div>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export default function LawFirmsPage() {
  return (
    <>
      <AuthHint />
      <main className="ys">
        <SiteNav
          links={navLinks}
          signup={
            <LegalSignupLink className="mf-when-out btn ink sm">
              Започнете безплатно
            </LegalSignupLink>
          }
        />

        <section className="adv-hero pad" data-scene>
          <PaperScene kind="law-hero" />
          <div className="adv-hero-copy">
            <span className="lbl adv-kicker">
              <i aria-hidden="true" /> Pakto за адвокатски кантори
            </span>
            <h1>
              Пропуснат срок не се поправя. Pakto Ви напомня{" "}
              <span className="adv-blue">преди него.</span>
            </h1>
            <p>
              Заседанията, сроковете и документите на кантората, подредени по
              дела. Pakto праща имейл на отговорника седмица и ден преди всеки
              срок, а клиентът вижда делото си от личен линк, вместо да звъни.
            </p>
            <div className="adv-ctas">
              <LegalSignupLink className="btn p">
                Започнете безплатно <ArrowRight className="size-4" />
              </LegalSignupLink>
              <Link href="#vazmozhnosti" className="btn">
                Вижте как работи
              </Link>
            </div>
            <ul className="adv-facts">
              <li>Безплатно, докато сме в бета</li>
              <li>Без банкова карта</li>
            </ul>
          </div>

          <div className="adv-stage" aria-hidden="true">
            <div className="adv-inbox">
              <div className="adv-inbox-top">
                <i />
                <i />
                <i />
                <span>Входяща поща</span>
                <em>1 ново</em>
              </div>
              <ul className="adv-inbox-list">
                <li className="new">
                  <span className="from">
                    Pakto <em>ново</em>
                  </span>
                  <b>Срок: Отговор на исковата молба</b>
                  <span>утре · т.д. 88/2026 · СГС</span>
                </li>
                <li>
                  <span className="from">
                    Иван Петров <em>07:12</em>
                  </span>
                  <b>Re: пълномощното</b>
                </li>
                <li>
                  <span className="from">
                    Pakto <em>07:30</em>
                  </span>
                  <b>Днес и утре: 2 заседания, 1 срок</b>
                </li>
                <li>
                  <span className="from">
                    ЕПЕП <em>вчера</em>
                  </span>
                  <b>Връчване на съдебен акт</b>
                </li>
                <li>
                  <span className="from">
                    Адвокатски съвет <em>вчера</em>
                  </span>
                  <b>Бюлетин, декември</b>
                </li>
                <li>
                  <span className="from">
                    М. Колева <em>пон</em>
                  </span>
                  <b>Документите от нотариуса</b>
                </li>
              </ul>
              <div className="adv-inbox-open">
                <div className="adv-email-bar">
                  <b>pakto</b>
                  <span>имейл · 07:30</span>
                </div>
                <dl className="adv-email-head">
                  <div>
                    <dt>От</dt>
                    <dd>Pakto</dd>
                  </div>
                  <div>
                    <dt>До</dt>
                    <dd>адв. Стоянова</dd>
                  </div>
                </dl>
                <p className="adv-email-subject">
                  Срок: Отговор на исковата молба · четвъртък, 10 декември
                </p>
                <div className="adv-email-body">
                  <span className="adv-email-kind">
                    Срок · напомняне 1 ден преди
                  </span>
                  <div className="adv-email-row">
                    <span>цял ден</span>
                    <div>
                      <b>Отговор на исковата молба</b>
                      <small>четвъртък, 10 декември · т.д. 88/2026 · СГС</small>
                    </div>
                  </div>
                  <span className="adv-email-link">Отвори в календара →</span>
                </div>
                <p className="adv-email-foot">
                  Напомняне от Pakto за Стоянова и партньори.
                </p>
              </div>
            </div>
            <span className="adv-inbox-chip">
              Имейл <b>1 седмица</b> и <b>1 ден</b> преди всеки срок
            </span>
          </div>
        </section>

        <section className="law-days" data-scene>
          <div className="law-days-stage pad">
            <PaperScene kind="law-days" />
            <h2>Pakto брои дните вместо Вас.</h2>
            <p className="law-days-lead">
              Въвеждате датата на връчване. Pakto изчислява последния ден и го
              мести, ако е почивен.
            </p>
            <ol>
              {term.map(([date, text]) => (
                <li key={date}>
                  <b>{date}</b>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="problem" className="sec tight lp">
          <Head
            num="01 / Проблемът"
            title="Един обикновен ден в кантората."
            text="Тефтерът, пощата и паметта вършат работа, докато делата са малко. Ето три момента и как изглеждат в Pakto."
          />
          <LegalProblems />
        </section>

        <LegalBento />

        <section id="klientat" className="sec">
          <Head
            num="03 / Клиентът"
            title="Клиентът знае какво става. И не Ви звъни."
            text="Получава личен линк по имейл. Без регистрация и без парола вижда своето дело, документите и хонорара, които сте му изпратили."
          />
          <div className="adv-client">
            <div className="adv-client-phone" aria-hidden="true">
              <div className="adv-client-screen">
                <span className="adv-client-firm">Стоянова и партньори</span>
                <b className="adv-client-title">Вашето дело</b>
                <span className="adv-client-no">гр.д. 1482/2026 · СРС</span>
                <div className="adv-client-card">
                  <span>Следващо заседание</span>
                  <b className="blue">14 януари, 10:30</b>
                  <span className="plain">СРС, зала 12</span>
                </div>
                <div className="adv-client-card">
                  <span>Хонорар за потвърждение</span>
                  <div className="adv-client-fee">
                    <span>Представителство, I инстанция</span>
                    <b>1 800 €</b>
                  </div>
                  <span className="adv-client-btn">Потвърждавам хонорара</span>
                </div>
                <div className="adv-client-card">
                  <span>Документи</span>
                  <div className="adv-client-doc">
                    <span>Протокол 26.11.pdf</span>
                    <span>от кантората</span>
                  </div>
                  <div className="adv-client-doc">
                    <span>Договор за наем.pdf</span>
                    <span>качен от Вас</span>
                  </div>
                  <span className="adv-client-up">+ Качете документ</span>
                </div>
              </div>
            </div>
            <ol className="adv-client-list">
              <li>
                <span>01</span>
                <div>
                  <h3>Вижда делото си</h3>
                  <p>
                    Производствата и номерата им, и заседанията, които отметнете
                    „Клиентът го вижда“. Нищо вътрешно не излиза.
                  </p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <h3>Потвърждава хонорара</h3>
                  <p>
                    Изпращате го с едно натискане. Клиентът го потвърждава от
                    линка, а Вие виждате датата и часа на потвърждението.
                  </p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <h3>Праща документи сам</h3>
                  <p>
                    Качва договори и снимки в делото, вместо да ги пръска по
                    имейли. Вие получавате известие.
                  </p>
                </div>
              </li>
              <li>
                <span>04</span>
                <div>
                  <h3>Не пропуска срещата</h3>
                  <p>
                    Ако изберете, ден преди събитието получава напомняне по
                    имейл. Линкът можете да спрете по всяко време.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section id="taina" className="sec">
          <Head
            num="04 / Тайна"
            title="Делата на кантората са само Ваши."
            text="Нищо не излиза извън кантората, докато не решите да го споделите."
          />
          <Rows rows={secrecy} label="Данни" />
        </section>

        <Pricing num="05 / Цени" legal />

        <section id="beta" className="final adv-final">
          <div className="adv-final-in">
            <div className="adv-final-copy">
              <span className="lbl">Бета · безплатно</span>
              <h2>
                Сложете първия срок в календара още днес
                <span className="opacity-50">.</span>
              </h2>
              <p>
                Без банкова карта. Изберете „Адвокатска кантора“ при
                регистрацията и Pakto се настройва за дела.
              </p>
              <div className="adv-final-ctas">
                <LegalSignupLink className="btn">
                  Започнете безплатно <ArrowRight className="size-4" />
                </LegalSignupLink>
                <Link href="/contact" className="btn adv-ghost">
                  Говорете с нас
                </Link>
              </div>
            </div>

            <div className="adv-card" aria-hidden="true">
              <div className="adv-card-top">
                <span>Срок</span>
                <span>гр.д. 1482/2026 · СРС</span>
              </div>
              <div className="adv-card-title">Становище по експертизата</div>
              <div className="adv-card-date">
                <b>14.12</b>
                <span>
                  понеделник
                  <small>12.12 е събота, срокът се мести</small>
                </span>
              </div>
              <ul>
                <li>
                  <span>1 седмица преди</span>
                  <span className="mono">07.12 ✓</span>
                </li>
                <li>
                  <span>1 ден преди</span>
                  <span className="mono">13.12 ✓</span>
                </li>
                <li>
                  <span>Отговорник</span>
                  <span>адв. Стоянова</span>
                </li>
              </ul>
              <div className="adv-card-foot">
                <i /> В календара на кантората
              </div>
            </div>
          </div>
        </section>

        <SiteFooter legal />
      </main>
    </>
  );
}
