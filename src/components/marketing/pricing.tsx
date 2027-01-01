"use client";

import Link from "next/link";
import { LegalSignupLink } from "./legal-signup-link";
import { ArrowRight, Check } from "lucide-react";
import { useState } from "react";

type Plan = {
  name: string;
  for: string;
  month: number;
  year: number;
  included: string;
  pro?: boolean;
  /** The text and whether it is bold: the limits that set the plans apart. */
  items: [text: string, strong: boolean][];
};

const start = { name: "Старт", month: 19, year: 190, included: "Включено" };
const pro = {
  name: "Про",
  month: 39,
  year: 390,
  included: "Всичко от Старт, плюс",
  pro: true,
};
const business = {
  name: "Бизнес",
  month: 79,
  year: 790,
  included: "Всичко от Про, плюс",
};

/**
 * The plans decided on 01.01.2027: Старт is the whole of Pakto for one person, the rest sell more
 * people and projects. Until the beta ends nobody pays and no limit is enforced.
 */
const plans: Plan[] = [
  {
    ...start,
    for: "Ако работиш сам.",
    items: [
      ["1 потребител", true],
      // A project counts once the client accepts the offer (or it is marked as agreed).
      ["До 5 проекта в работа. Чакащите оферти не се броят", true],
      ["Оферти, които клиентът приема от телефона си", false],
      ["Етапи и срокове, които клиентът вижда", false],
      ["Кой колко е платил и колко още дължи", false],
      ["Напомняния до клиента за оферта и плащане", false],
      ["Каталог и шаблони за по-бързи оферти", false],
    ],
  },
  {
    ...pro,
    for: "За фирма до 5 души.",
    items: [
      ["До 5 потребители", true],
      ["Неограничен брой проекти", true],
      ["Задачи за всеки от екипа", false],
      ["Всеки вижда само проектите, които му дадеш", false],
      ["Готови роли: кой прави оферти и кой вижда парите", false],
      ["Втори собственик с пълен достъп", false],
      ["Твоето лого в портала и в PDF офертите", false],
    ],
  },
  {
    ...business,
    for: "За фирма с повече от 5 души.",
    items: [
      ["До 50 потребители", true],
      ["Избираш правата на всеки човек поотделно", false],
    ],
  },
];

/** /advokati speaks to the firm as "Вие" and in its words; every plan has unlimited cases. */
const legalPlans: Plan[] = [
  {
    ...start,
    for: "За адвокат, който работи сам.",
    items: [
      ["1 потребител", true],
      ["Неограничен брой дела", true],
      ["Зареждане от ЕПЕП, със заседанията и актовете", false],
      ["Изчисляване на срокове по ГПК, АПК и НПК", false],
      ["Напомняния по имейл и на телефона", false],
      ["Промени за страните в Търговския регистър", false],
      ["Хонорари, разноски и списък по чл. 80 ГПК", false],
      ["Личен линк, на който клиентът следи делото си", false],
      ["Документи по делата, до 5 GB", false],
    ],
  },
  {
    ...pro,
    for: "За кантора до 5 души.",
    items: [
      ["До 5 потребители", true],
      ["Общ календар с отговорник за всяко заседание и срок", false],
      ["Всеки колега вижда само делата, които му дадете", false],
      ["Готови роли за адвокат и сътрудник", false],
      ["Втори собственик с пълен достъп", false],
      ["Вашето лого в страницата на клиента", false],
    ],
  },
  {
    ...business,
    for: "За кантора с повече от 5 души.",
    items: [
      ["До 50 потребители", true],
      ["Избирате правата на всеки колега поотделно", false],
    ],
  },
];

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
            ? "Цените по-долу важат след края на бетата. Ще Ви предупредим поне 30 дни по-рано."
            : "Цените по-долу важат след края на бетата. Ще те предупредим поне 30 дни по-рано."}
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
        <p className="pr-rule">
          {legal
            ? "Делата са без ограничение във всеки план. Разликата е в броя хора."
            : "Оферти, етапи, плащания и клиентски портал има във всеки план. Разликата е в броя хора и проекти."}
        </p>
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
          {(legal ? legalPlans : plans).map((plan) => (
            <article
              key={plan.name}
              className={plan.pro ? "pr-plan pro" : "pr-plan"}
            >
              {plan.pro ? (
                <div className="pr-badge lbl">★ Препоръчан</div>
              ) : null}
              <h3>{plan.name}</h3>
              <p className="pr-for">{plan.for}</p>
              <div className="pr-price">
                <b>{yearly ? plan.year : plan.month}</b>
                <span>€ / {yearly ? "год" : "мес"}</span>
              </div>
              <p className="pr-sub">
                {yearly ? `= ${perMonth(plan.year)} € на месец` : " "}
              </p>
              <p className="lbl pr-incl">{plan.included}</p>
              <ul>
                {plan.items.map(([text, strong]) => (
                  <li key={text} className={strong ? "new" : undefined}>
                    <Check className="size-4" />
                    {text}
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
          Цените са без ДДС. На въпроси отговаряме обикновено до един работен
          ден.
        </p>
      </div>
    </section>
  );
}
