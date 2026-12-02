import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import { LegalBento } from "@/components/marketing/legal-bento";
import { LegalProblems } from "@/components/marketing/legal-problems";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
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

const navLinks = [
  { href: "/", label: "Начало" },
  { href: "#problem", label: "Проблемът" },
  { href: "#vazmozhnosti", label: "Възможности" },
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

        <section className="adv-hero pad">
          <div className="adv-hero-copy">
            <span className="lbl adv-kicker">
              <i aria-hidden="true" /> Pakto за адвокатски кантори
            </span>
            <h1>
              Всеки срок
              <br />
              в календара.
              <br />
              <span className="adv-blue">
                Напомняне
                <br />
                преди него.
              </span>
            </h1>
            <p>
              Заседанията, сроковете и документите на кантората, подредени по
              дела. Pakto пише на отговорника преди всеки срок, а клиентът вижда
              делото си от личен линк, вместо да звъни.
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
              <li>Работи и от телефона</li>
            </ul>
          </div>

          <div className="adv-stage" aria-hidden="true">
            <div className="adv-email">
              <div className="adv-email-bar">
                <b>pakto</b>
                <span>Входяща поща</span>
              </div>
              <dl className="adv-email-head">
                <div>
                  <dt>От</dt>
                  <dd>Pakto · Стоянова и партньори</dd>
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
                <span className="adv-email-kind">Срок</span>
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

            <div className="adv-lock">
              <div className="adv-lock-screen">
                <span className="adv-lock-date">сряда, 9 декември</span>
                <b className="adv-lock-time">07:30</b>
                <ul>
                  <li className="new">
                    <span className="adv-lock-app">
                      <i>p</i> Pakto <em>сега</em>
                    </span>
                    <b>Срок: Отговор на исковата молба</b>
                    <span>утре · т.д. 88/2026 · СГС</span>
                  </li>
                  <li>
                    <span className="adv-lock-app">
                      <i>p</i> Pakto <em>07:30</em>
                    </span>
                    <b>Днес и утре: 2 заседания, 1 срок</b>
                    <span>09:30 гр.д. 1482/2026 · СРС, зала 12</span>
                  </li>
                  <li>
                    <span className="adv-lock-app">
                      <i>p</i> Pakto <em>вчера</em>
                    </span>
                    <b>Клиентът потвърди хонорара</b>
                    <span>Иван Петров · 1 800 €</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="problem" className="sec tight lp">
          <Head
            num="01 / Проблемът"
            title="Пропуснатият срок не се поправя."
            text="Тефтерът, пощата и паметта вършат работа, докато делата са малко. Ето четири момента от обикновен ден и как изглеждат в Pakto."
          />
          <LegalProblems />
        </section>

        <LegalBento />

        <section id="taina" className="sec">
          <Head
            num="03 / Тайна"
            title="Делата на кантората са само Ваши."
            text="Нищо не излиза извън кантората, докато не решите да го споделите."
          />
          <Rows rows={secrecy} label="Данни" />
        </section>

        <Pricing num="04 / Цени" legal />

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

        <SiteFooter />
      </main>
    </>
  );
}
