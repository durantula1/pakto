"use client";

import Link from "next/link";
import { LegalSignupLink } from "./legal-signup-link";
import { ArrowRight, Check } from "lucide-react";
import { useState } from "react";

/** The plans decided on 24.11.2026 (pricing plan doc). Until the beta ends nobody pays; the banner says so. */
const plans = [
  {
    name: "Старт",
    for: "За самостоятелен специалист или малка фирма.",
    month: 19,
    year: 190,
    included: "Включено",
    items: [
      ["Работиш по 2 проекта едновременно", false],
      ["1 служител в акаунта", false],
      ["Клиентът потвърждава офертата с код от имейл", false],
      ["Договорените цени и срокове остават записани", false],
      ["Клиентът пише въпросите си в портала, не по телефона", false],
      ["Автоматични напомняния към клиента", false],
      ["Клиентът приема всеки етап, когато е готов", false],
      ["До 20 често ползвани позиции за по-бързи оферти", false],
    ],
  },
  {
    name: "Про",
    for: "За фирма или кантора с екип и много проекти.",
    month: 39,
    year: 390,
    included: "Всичко от Старт, плюс",
    pro: true,
    items: [
      ["Неограничен брой проекти и дела", true],
      ["До 5 служители", true],
      ["Вноските и плащанията по всеки проект", false],
      ["Задачи за екипа и екран с това, което предстои днес", false],
      ["Всеки служител вижда само проектите, които му даваш", false],
      ["Шаблони за повтарящи се оферти", false],
      ["Твоето лого пред клиентите", false],
    ],
  },
  {
    name: "Бизнес",
    for: "За голям екип със собствени правила.",
    month: 79,
    year: 790,
    included: "Всичко от Про, плюс",
    items: [
      ["До 50 служители", true],
      ["Сам решаваш какво може всеки служител", false],
      ["Втори собственик с пълен достъп", false],
      ["Бърз отговор от поддръжката", false],
    ],
  },
] as const;

/**
 * /advokati speaks to the firm as "Вие" and in its words. Law firms are limited by users, not by
 * cases (Mitko, 02.12.2026): every plan has unlimited cases. An empty string hides the line.
 */
const legalItems: Record<string, string> = {
  "Работиш по 2 проекта едновременно": "Неограничен брой дела",
  "Клиентът потвърждава офертата с код от имейл":
    "Клиентът потвърждава хонорара с едно натискане",
  "Договорените цени и срокове остават записани":
    "Уговореният хонорар остава записан с дата и час",
  "Клиентът пише въпросите си в портала, не по телефона":
    "Клиентът следи делото си от личен линк",
  "Автоматични напомняния към клиента":
    "Календар, напомняния по имейл и сутрешен имейл",
  "Клиентът приема всеки етап, когато е готов":
    "Производства, изчисляване на срокове и хранилище за файлове",
  "До 20 често ползвани позиции за по-бързи оферти":
    "Заседанията и в Google или Apple календара",
  "Неограничен брой проекти и дела": "",
  "Задачи за екипа и екран с това, което предстои днес":
    "Общ календар на кантората за целия екип",
  "Вноските и плащанията по всеки проект":
    "Плащанията по хонорарите: какво е платено и какво остава",
  "Всеки служител вижда само проектите, които му даваш":
    "Всеки колега вижда само делата, които му дадете",
  "1 служител в акаунта": "1 потребител",
  "До 5 служители": "До 5 потребители",
  "До 50 служители": "До 50 потребители",
  "Шаблони за повтарящи се оферти": "Отговорник за всяко заседание и срок",
  "Твоето лого пред клиентите": "Вашето лого пред клиентите",
  "Сам решаваш какво може всеки служител": "Решавате какво може всеки колега",
  "За самостоятелен специалист или малка фирма.":
    "За адвокат на свободна практика.",
  "За фирма или кантора с екип и много проекти.":
    "За кантора с няколко адвокати.",
  "За голям екип със собствени правила.": "За голямо адвокатско дружество.",
};

const perMonth = (value: number) => (value / 12).toFixed(2).replace(".", ",");

export function Pricing({
  num,
  legal = false,
  compact = false,
}: {
  num: string;
  legal?: boolean;
  /** Homepage: the heading already says "free while in beta", so no blue band and no sign-up band. */
  compact?: boolean;
}) {
  const [yearly, setYearly] = useState(false);
  return (
    <section id="ceni" className="sec pr">
      <div className="g12 sh">
        <div className="num lbl">{num}</div>
        <h2 className="rv">Безплатно, докато сме в бета.</h2>
        <p className="rv">
          {legal
            ? "Цените по-долу ще важат след края на бетата. Ще Ви предупредим предварително."
            : "Цените по-долу ще важат след края на бетата. Ще те предупредим предварително."}
        </p>
      </div>
      <div className="pad">
        {compact ? null : (
          <div className="pr-beta">
            <span className="lbl">Бета</span>
            <p>
              <b>
                Сега Pakto е безплатен, с всички функции и без банкова карта.
              </b>{" "}
              Плащане ще има чак след края на бетата и само ако{" "}
              {legal ? "изберете" : "избереш"} план.
            </p>
          </div>
        )}
        <div className="pr-toggle" role="group" aria-label="Период на плащане">
          <button
            type="button"
            aria-pressed={!yearly}
            onClick={() => setYearly(false)}
          >
            Месечно
          </button>
          <button
            type="button"
            aria-pressed={yearly}
            onClick={() => setYearly(true)}
          >
            Годишно <span>2 мес. безплатно</span>
          </button>
        </div>
        <div className="pr-grid">
          {plans.map((plan) => (
            <article
              key={plan.name}
              className={"pro" in plan ? "pr-plan pro" : "pr-plan"}
            >
              {"pro" in plan ? (
                <div className="pr-badge lbl">★ Препоръчан</div>
              ) : null}
              <h3>{plan.name}</h3>
              <p className="pr-for">
                {legal ? (legalItems[plan.for] ?? plan.for) : plan.for}
              </p>
              <div className="pr-price">
                <b>{yearly ? plan.year : plan.month}</b>
                <span>€ / {yearly ? "год" : "мес"}</span>
              </div>
              <p className="pr-sub">
                {yearly ? `= ${perMonth(plan.year)} € на месец` : " "}
              </p>
              <p className="lbl pr-incl">{plan.included}</p>
              <ul>
                {plan.items
                  .filter(([text]) => !legal || legalItems[text] !== "")
                  .map(([text, strong]) => (
                    <li key={text} className={strong ? "new" : undefined}>
                      <Check className="size-4" />
                      {legal ? (legalItems[text] ?? text) : text}
                    </li>
                  ))}
              </ul>
            </article>
          ))}
        </div>
        {compact ? null : (
          <div className="pr-band">
            <div>
              <b>
                {legal
                  ? "Започнете сега, безплатно."
                  : "Започни сега, безплатно."}
              </b>
              <span>Без карта. Нищо не се плаща по време на бетата.</span>
            </div>
            {legal ? (
              <LegalSignupLink className="btn p">
                Започнете безплатно <ArrowRight className="size-4" />
              </LegalSignupLink>
            ) : (
              <Link href="/sign-up" prefetch={false} className="btn p">
                Започни безплатно <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        )}
        <p className="pr-note mono">
          Цените са без ДДС ·{" "}
          {legal
            ? "Календарът, сутрешният имейл и хранилището са във всеки план"
            : "За всяка фирма, която работи по проекти"}
        </p>
      </div>
    </section>
  );
}
