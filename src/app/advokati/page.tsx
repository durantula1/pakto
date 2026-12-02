import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../site.css";

import { AuthHint } from "@/components/marketing/auth-hint";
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
    "Всеки срок е в календара на кантората, а напомнянето идва по имейл седмица и ден преди него.",
  ],
  [
    "02",
    "„Клиентът пак звъни: има ли нещо ново?“",
    "От личния си линк той вижда следващото заседание, хода на делото и документите, които сте му споделили.",
  ],
  [
    "03",
    "„Протоколът е някъде в пощата.“",
    "Всичко по делото е в едно досие: производства, документи по папки, версии и срокове.",
  ],
  [
    "04",
    "„Кой колега ходи утре в Районния?“",
    "Всяко заседание има отговорник и той получава напомняне. А в 7:30 сутринта всеки получава „Днес и утре“.",
  ],
];

const calendar: [string, string, string][] = [
  [
    "А",
    "Заседания, срокове, срещи, задачи",
    "Седмичен и месечен изглед, „Всички“ или „Моите“. Всяко събитие е вързано с делото и производството си.",
  ],
  [
    "Б",
    "Напомняния по имейл",
    "На Вас, на отговорника или на клиента: седмица, ден, два часа или час преди събитието.",
  ],
  [
    "В",
    "Отложено заседание",
    "Отбелязвате новата дата с едно действие. Старото заседание остава в историята, а клиентът може да получи имейл.",
  ],
  [
    "Г",
    "Google или Apple Календар",
    "Абонирате се с един личен линк и събитията на кантората се появяват и в календара на телефона Ви.",
  ],
];

const dossier: [string, string, string][] = [
  [
    "А",
    "Производства",
    "Едно дело може да мине през няколко инстанции. За всяка пазите съд, номер, състав и статус.",
  ],
  [
    "Б",
    "Срочник",
    "Въвеждате датата на връчване, а Pakto смята последния ден по ГПК, АПК или НПК, с почивните и празничните дни, и го слага в календара.",
  ],
  [
    "В",
    "Файлове",
    "Папки, версии на един документ, снимка с телефона и архив на цялото дело с едно сваляне.",
  ],
  [
    "Г",
    "Какво вижда клиентът",
    "Всеки документ е вътрешен, докато не решите да го споделите.",
  ],
];

const client: [string, string, string][] = [
  [
    "01",
    "Личен линк, без регистрация",
    "Клиентът вижда само своето дело и само документите, които сте споделили.",
  ],
  [
    "02",
    "Знае кога е следващото заседание",
    "И получава напомняне, ако сте го включили за него.",
  ],
  [
    "03",
    "Изпраща документи сам",
    "Качва ги от линка си, те отиват в папка „От клиента“, а Вие получавате известие.",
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
            Делата, заседанията и сроковете на кантората на едно място.
            Напомняне по имейл преди всеки срок. Клиентът вижда хода на делото
            от личен линк, без да звъни.
          </p>
          <div className="adv-ctas">
            <LegalSignupLink className="btn p">
              Започнете безплатно <ArrowRight className="size-4" />
            </LegalSignupLink>
            <Link href="#kalendar" className="btn">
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
            text="Тефтерът, имейлът и паметта вършат работа, докато делата са десет. После нещо се изпуска."
          />
          <Rows rows={problems} label="Проблеми и решения" />
        </section>

        <section id="kalendar" className="sec">
          <Head
            num="02 / Календар"
            title="Календар, който знае за делата."
            text="Заседания, срокове и срещи с клиенти в една седмица. Пуска се от настройките на кантората."
          />
          <Rows rows={calendar} label="Календар" />
        </section>

        <section id="dosie" className="sec">
          <Head
            num="03 / Досие"
            title="Всичко по делото, на едно място."
            text="Съд, номер, състав, производства, срокове и файлове. Делото е папка, която не се губи."
          />
          <Rows rows={dossier} label="Досие" />
        </section>

        <section id="klient" className="sec">
          <Head
            num="04 / Клиентът"
            title="Спокоен клиент, по-малко обаждания."
            text="Клиентът няма акаунт и парола. Отваря делото си от линк, който Вие му изпращате."
          />
          <Rows rows={client} label="Клиентът" />
        </section>

        <section id="honorar" className="sec">
          <Head
            num="05 / Хонорар · по избор"
            title="Договорен хонорар, без недоразумения."
            text="Ако желаете, изпращате предложение за хонорар. Клиентът го приема от линка си, а приемането остава записано с дата и час. Не Ви трябва? Изключвате го от настройките."
          />
        </section>

        <section id="taina" className="sec">
          <Head
            num="06 / Тайна"
            title="Делата на кантората са само Ваши."
            text="Адвокатската тайна е и наша грижа. Ето какво правим с данните."
          />
          <Rows rows={secrecy} label="Данни" />
        </section>

        <Pricing num="07 / Цени" legal />

        <section id="beta" className="final">
          <div className="in">
            <h2>
              Следващият срок вече е в календара
              <span className="opacity-50">.</span>
            </h2>
            <div className="row">
              <p>
                Безплатно по време на бетата, без банкова карта. Изберете
                „Адвокатска кантора“ и Pakto се настройва за дела.
              </p>
              <div className="flex flex-wrap gap-2">
                <LegalSignupLink className="btn">
                  Започнете безплатно
                </LegalSignupLink>
                <Link href="/contact" className="btn">
                  Говорете с нас
                </Link>
              </div>
            </div>
          </div>
        </section>

        <SiteFooter />
      </main>
    </>
  );
}
