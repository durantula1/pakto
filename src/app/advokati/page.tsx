import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";
import "../story.css";
import "../safe.css";
import "./law.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import { LawCalendar } from "@/components/marketing/law-calendar";
import { LawFolder } from "@/components/marketing/law-folder";
import { LawPhone } from "@/components/marketing/law-phone";
import { LawStory } from "@/components/marketing/law-story";
import { LegalProblems } from "@/components/marketing/legal-problems";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { Pricing } from "@/components/marketing/pricing";
import { Safe } from "@/components/marketing/safe";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/legal";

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
const secrecy = [
  [
    "Колегите виждат само своите дела",
    "Всеки адвокат и сътрудник вижда делата, до които сте му дали достъп.",
  ],
  [
    "Клиентът вижда само своето дело",
    "И само това, което сте му споделили. Линкът е личен и можете да го спрете по всяко време.",
  ],
  [
    "Виждате кой е отварял делото",
    "Кой, кога и кой файл. Документ се отваря само от човек с достъп, препратеният линк не отваря нищо.",
  ],
  [
    "Втори код при вход",
    "По желание, от приложение на телефона. Който научи паролата Ви, пак не може да влезе без кода.",
  ],
  [
    "Всяка нощ правим копие",
    "Копието на делата и файловете е на отделно място, заключено с ключ, който имаме само ние.",
  ],
  [
    "Данните са Ваши",
    `Изтегляте цялото дело в един ZIP. Ако закриете кантората, данните се изтриват от приложението след ${ACCOUNT_DELETION_GRACE_DAYS} дни.`,
  ],
] as const;

/** What goes into the safe: things only the firm sees. */
const papers = [
  ["Искова молба", "гр. д. 1482/2026"],
  ["Бележка", "Клиентът иска спогодба"],
  ["Хонорар", "1 800 €"],
] as const;

const navLinks = [
  { href: "#vazmozhnosti", label: "Всички функции" },
  { href: "#telefon", label: "Мобилно приложение" },
  { href: "#taina", label: "Сигурност" },
  { href: "#ceni", label: "Цени" },
  { href: "/faq", label: "Въпроси" },
];

const signUp = (
  <LegalSignupLink className="btn p">
    Започнете безплатно <ArrowRight className="size-4" />
  </LegalSignupLink>
);

function Head({ title, text }: { title: string; text: string }) {
  return (
    <div className="law-head pad">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export default function LawFirmsPage() {
  return (
    <>
      <AuthHint />
      <main className="ys law">
        <SiteNav
          links={navLinks}
          signup={
            <LegalSignupLink className="mf-when-out btn ink sm">
              Започнете безплатно
            </LegalSignupLink>
          }
        />

        <LawStory start={signUp} finish={signUp} />

        <LawCalendar />

        <section id="problem" className="sec tight lp">
          <Head
            title="Един обикновен ден в кантората."
            text="Тефтерът, пощата и паметта вършат работа, докато делата са малко. Ето три момента и как изглеждат в Pakto."
          />
          <LegalProblems />
        </section>

        <LawFolder />

        <LawPhone />

        <section id="klientat" className="sec">
          <Head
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
                <div>
                  <h3>Вижда делото си</h3>
                  <p>
                    Производствата и номерата им, и заседанията, които отметнете
                    „Клиентът го вижда“. Нищо вътрешно не излиза.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Потвърждава хонорара</h3>
                  <p>
                    Изпращате го с едно натискане. Клиентът го потвърждава от
                    линка, а Вие виждате датата и часа на потвърждението.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Праща документи сам</h3>
                  <p>
                    Качва договори и снимки в делото, вместо да ги пръска по
                    имейли. Вие получавате известие.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Знае за промените</h3>
                  <p>
                    Ако изберете, получава имейл, щом съдът премести
                    заседанието, и напомняне ден преди него.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section id="taina" className="law-secrecy pad">
          <div className="law-secrecy-top">
            <div>
              <h2>Делата на кантората са само Ваши.</h2>
              <p>
                Нищо не излиза извън кантората, докато не решите да го
                споделите.
              </p>
            </div>
            <Safe papers={papers} />
          </div>
          <ul>
            {secrecy.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <Pricing num="" legal />

        <section id="beta" className="final adv-final">
          <div className="adv-final-in">
            <div className="adv-final-copy">
              <h2>Сложете първия срок в календара още днес.</h2>
              <p>
                Без банкова карта. В последната стъпка на регистрацията
                потвърждавате „Адвокатска кантора“ и Pakto се настройва за дела.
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
                  работен ден
                  <small>12.12 е почивен, срокът се мести</small>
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
