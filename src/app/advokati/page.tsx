import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import { LegalBento } from "@/components/marketing/legal-bento";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { Pricing } from "@/components/marketing/pricing";
import { SiteFooter, SubpageHeader } from "@/components/marketing/site-chrome";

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
    "Срокът влиза в календара, а Pakto Ви пише седмица и ден преди него.",
  ],
  [
    "02",
    "„Клиентът пак звъни: има ли нещо ново?“",
    "Той вижда следващото заседание и споделените документи от личния си линк.",
  ],
  [
    "03",
    "„Протоколът е някъде в пощата.“",
    "Всеки документ е в папка на делото, с всичките си версии.",
  ],
  [
    "04",
    "„Кой колега ходи утре в Районния?“",
    "Всяко заседание има отговорник. В 7:30 сутринта всеки получава деня си по имейл.",
  ],
];

const secrecy: [string, string, string][] = [
  [
    "01",
    "Само Вашият екип",
    "Всеки колега вижда делата, до които сте му дали достъп.",
  ],
  [
    "02",
    "Клиентът вижда само своето",
    "Линкът е личен и можете да го спрете по всяко време.",
  ],
  [
    "03",
    "Няма публични линкове към файлове",
    "Всеки документ се отваря само след проверка кой го иска и дали има достъп до него.",
  ],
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
        <SubpageHeader />

        <section className="adv-hero pad">
          <span className="lbl adv-kicker">
            <i aria-hidden="true" /> Pakto за адвокатски кантори
          </span>
          <h1>
            Всяко дело.
            <br />
            Всеки срок.
            <br />
            <span className="adv-blue">Под контрол.</span>
          </h1>
          <p>
            Заседанията, сроковете и документите на цялата кантора на едно
            място. Pakto напомня преди всеки срок, а клиентът следи делото си от
            личен линк, вместо да звъни.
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
            <li>Данните на кантората са само Ваши</li>
          </ul>
        </section>

        <section id="problem" className="sec">
          <Head
            num="01 / Проблемът"
            title="Пропуснатият срок не се поправя."
            text="Тефтерът и паметта стигат за десет дела. За петдесет вече не."
          />
          <Rows rows={problems} label="Проблеми и решения" />
        </section>

        <LegalBento />

        <section id="taina" className="sec">
          <Head
            num="03 / Тайна"
            title="Делата на кантората са само Ваши."
            text="Адвокатската тайна не е опция. Затова достъпът е затворен по подразбиране."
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
