import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import { LegalBento } from "@/components/marketing/legal-bento";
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
const problems: [string, string, string][] = [
  [
    "01",
    "„Сроковете са ми в тефтера.“",
    "Записвате срока към делото. Pakto Ви напомня по имейл седмица и ден преди него.",
  ],
  [
    "02",
    "„Клиентът пак звъни: има ли нещо ново?“",
    "Клиентът вижда от личния си линк следващото заседание и документите, които сте му споделили.",
  ],
  [
    "03",
    "„Протоколът е някъде в пощата.“",
    "Всеки документ е в папка на делото, с всичките си версии.",
  ],
  [
    "04",
    "„Кой колега ходи утре в Районния?“",
    "Всяко заседание има отговорник. В 7:30 сутринта всеки получава по имейл своите заседания и срокове.",
  ],
];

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
            <div className="adv-mail">
              <span className="adv-mail-from">
                <b>Pakto</b> · до адв. Стоянова · 07:30
              </span>
              <b>Утре изтича срок: Отговор на исковата молба</b>
              <span>т.д. 88/2026 · СГС · 3 търговско отделение</span>
            </div>

            <div className="adv-today">
              <div className="adv-today-top">
                <span>Днес · сряда, 9 декември</span>
                <span>Стоянова и партньори</span>
              </div>
              <div className="adv-today-stats">
                <div>
                  <span>Днес</span>
                  <b>3</b>
                </div>
                <div className="late">
                  <span>Срокове до 7 дни</span>
                  <b>4</b>
                </div>
                <div>
                  <span>Активни дела</span>
                  <b>38</b>
                </div>
              </div>
              <ul>
                <li>
                  <span className="mono">09:30</span>
                  <span className="tag h">Заседание</span>
                  <span>
                    гр.д. 1482/2026 · СРС<small>зала 12 · адв. Стоянова</small>
                  </span>
                </li>
                <li>
                  <span className="mono">14:00</span>
                  <span className="tag m">Среща</span>
                  <span>
                    Иван Петров<small>подписване на пълномощно</small>
                  </span>
                </li>
                <li className="late">
                  <span className="mono">цял ден</span>
                  <span className="tag s">Срок</span>
                  <span>
                    Становище по експертизата
                    <small>гр.д. 1482/2026 · изтича днес</small>
                  </span>
                </li>
              </ul>
            </div>

            <div className="adv-phone">
              <div className="adv-phone-in">
                <span className="adv-phone-firm">Стоянова и партньори</span>
                <b className="adv-phone-title">Вашето дело</b>
                <span className="adv-phone-no">гр.д. 1482/2026 · СРС</span>
                <div className="adv-phone-next">
                  <span>Следващо заседание</span>
                  <b>14 януари</b>
                  <span>10:30 · зала 12</span>
                </div>
                <div className="adv-phone-fee">
                  <span>Хонорар · I инстанция</span>
                  <b>1 800 €</b>
                  <span className="adv-phone-btn">Потвърждавам хонорара</span>
                </div>
              </div>
            </div>

            <span className="adv-stamp">✓ Потвърден 18:04</span>
          </div>
        </section>

        <section id="problem" className="sec">
          <Head
            num="01 / Проблемът"
            title="Пропуснатият срок не се поправя."
            text="Тефтерът, пощата и паметта вършат работа, докато делата са малко."
          />
          <Rows rows={problems} label="Проблеми и решения" />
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
