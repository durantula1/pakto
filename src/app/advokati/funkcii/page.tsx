import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import "../../site.css";

import { AuthHint } from "@/components/marketing/auth-hint";
import {
  lawFeatureCount,
  lawFeatures,
} from "@/components/marketing/law-features";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Всички функции за адвокатски кантори",
  description: `${lawFeatureCount} функции за кантората на едно място: дела от ЕПЕП, срокове по ГПК, АПК и НПК, заседания, документи, хонорари, разноски и личен линк за клиента.`,
  alternates: { canonical: "/advokati/funkcii" },
};

const navLinks = [
  { href: "/advokati#vazmozhnosti", label: "Възможности" },
  { href: "/advokati/funkcii", label: "Всички функции" },
  { href: "/advokati#taina", label: "Сигурност" },
  { href: "/advokati#ceni", label: "Цени" },
  { href: "/faq", label: "Въпроси" },
];

type Row = { label: string; value: string; tone?: "ok" | "blue" };

/** Three real screens in miniature: the numbers in each are one consistent example. */
const cards: { title: string; rows: Row[] }[] = [
  {
    title: "Делото се зарежда от ЕПЕП",
    rows: [
      { label: "гр. д. 1482/2026", value: "Намерено", tone: "ok" },
      { label: "Заседания", value: "2" },
      { label: "Актове", value: "3" },
    ],
  },
  {
    title: "От акта до последния ден",
    rows: [
      { label: "Решение № 412, връчено на", value: "18.12.2026" },
      { label: "Въззивна жалба", value: "2 седмици" },
      { label: "Последен ден", value: "04.01.2027", tone: "blue" },
    ],
  },
  {
    title: "Клиентът потвърждава сам",
    rows: [
      { label: "Представителство", value: "1 800 €" },
      { label: "Изпратено", value: "14.12, 10:05" },
      { label: "Потвърдено", value: "14.12, 11:40", tone: "ok" },
    ],
  },
];

export default function LawFeaturesPage() {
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
        <div className="pad pt-12 pb-16 md:pt-20 md:pb-24">
          <h1 className="max-w-4xl text-[2.5rem] leading-[1.02] font-bold tracking-[-0.045em] text-balance md:text-7xl">
            Всичко, което Pakto прави за кантората.
          </h1>
          <p className="mt-5 text-lg text-muted-foreground md:text-xl">
            {lawFeatureCount} функции, които работят днес.
          </p>

          <div className="mt-10 grid gap-4 md:mt-14 md:grid-cols-3 md:gap-6">
            {cards.map((card) => (
              <section key={card.title} className="border border-ink bg-white">
                <h2 className="border-b border-ink px-5 py-4 text-lg font-bold tracking-tight">
                  {card.title}
                </h2>
                <dl className="px-5 py-2">
                  {card.rows.map((row) => (
                    <div
                      key={row.label}
                      className="flex min-h-12 items-center justify-between gap-4 border-b border-hairline py-2 last:border-b-0"
                    >
                      <dt>{row.label}</dt>
                      <dd
                        className={cn(
                          "shrink-0 font-semibold tabular-nums",
                          row.tone === "blue" && "text-blue",
                          row.tone === "ok" &&
                            "border border-ok bg-ok-tint px-2 py-0.5 text-sm text-ok",
                        )}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>

          <div className="mt-14 md:mt-20">
            {lawFeatures.map((group) => (
              <section
                key={group.title}
                className="grid gap-6 border-t border-ink py-8 md:grid-cols-[14rem_1fr] md:gap-10 md:py-10 lg:grid-cols-[17rem_1fr]"
              >
                <h2 className="text-2xl font-bold tracking-tight md:text-3xl">
                  {group.title}
                </h2>
                <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((item) => (
                    <li key={item.title}>
                      <h3 className="text-lg font-bold tracking-tight">
                        {item.title}
                      </h3>
                      <p className="mt-1 leading-relaxed text-muted-foreground">
                        {item.text}
                      </p>
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="mt-1 inline-flex min-h-9 items-center font-semibold text-blue underline-offset-4 hover:underline"
                        >
                          Пробвайте без регистрация
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-5 border-t border-ink pt-10">
            <p className="max-w-xl text-2xl font-bold tracking-tight text-balance">
              Безплатно, докато сме в бета. Без банкова карта.
            </p>
            <LegalSignupLink className="btn p">
              Започнете безплатно <ArrowRight className="size-4" />
            </LegalSignupLink>
          </div>
        </div>
        <SiteFooter legal />
      </main>
    </>
  );
}
