import type { ReactNode } from "react";

/*
 * "Как работи": one project from the offer to the last payment. The page splits in two, the firm on
 * paper and the client on blue; each step is written on the side that acts, and its card lands on the
 * other side. Static HTML: the cards cross the line with a CSS scroll timeline (home.css) and simply
 * stand in place where that is unsupported or motion is reduced.
 */

type Side = "firm" | "client";

const steps: {
  by: Side;
  date: string;
  title: string;
  text: string;
  card: ReactNode;
}[] = [
  {
    by: "firm",
    date: "18.11, 09:14",
    title: "Пращаш офертата.",
    text: "Клиентът получава линк по имейл и я отваря от телефона си. Без регистрация и без парола.",
    card: (
      <>
        <CardHead title="Кухня, ул. Шипка 9" tag="Версия 1" />
        <Line name="Шкафове, 4,2 л.м." value="5 460 €" />
        <Line name="Плот кварц" value="1 974 €" />
        <Line name="Монтаж" value="720 €" />
        <Line name="Общо" value="8 154 €" strong />
      </>
    ),
  },
  {
    by: "client",
    date: "20.11, 11:08",
    title: "Иска промяна.",
    text: "Пише я направо в офертата, не в чата. Ти получаваш известие.",
    card: (
      <blockquote>
        Може ли плотът да е гранит? И осветление под шкафовете.
        <footer>Георги Иванов, към версия 1</footer>
      </blockquote>
    ),
  },
  {
    by: "firm",
    date: "20.11, 13:55",
    title: "Пращаш версия\u00a02.",
    text: "Старата остава заключена в историята. Клиентът вижда разликите ред по ред, с новата сума.",
    card: (
      <>
        <CardHead title="Какво се промени" tag="Версия 2" />
        <Line name="Плот гранит вместо кварц" value="−220 €" diff />
        <Line name="Осветление под шкафовете" value="+540 €" diff />
        <Line name="Общо" value="8 474 €" strong />
      </>
    ),
  },
  {
    by: "client",
    date: "20.11, 14:32",
    title: "Одобрява.",
    text: "Пише името си и шестцифрен код от имейла. Получава разписка в PDF, а ти известие.",
    card: (
      <div className="side-yes">
        <b>Одобрена версия 2</b>
        <span>Георги Иванов</span>
        <span className="num">20.11.2026, 14:32</span>
      </div>
    ),
  },
  {
    by: "firm",
    date: "05.12, 16:40",
    title: "Предаваш етап.",
    text: "Екипът отбелязва задачите си, ти предаваш етапа, а клиентът го приема от телефона.",
    card: (
      <>
        <CardHead title="Етап 2 от 3" tag="Готов" />
        <Line name="Демонтаж и замерване" value="приет" />
        <Line name="Шкафове и плот" value="чака те" diff />
        <Line name="Монтаж и осветление" value="до 12.12" />
      </>
    ),
  },
  {
    by: "client",
    date: "06.12, 09:20",
    title: "Плаща.",
    text: "Натиска „Платих“, а ти потвърждаваш, че парите са дошли. Двамата виждате колко остава.",
    card: (
      <>
        <CardHead title="Плащания" tag="5 932 € от 8 474 €" />
        <Line name="Аванс 30%" value="2 542 €" ok />
        <Line name="След етап 2, 40%" value="3 390 €" ok />
        <Line name="При предаване" value="2 542 €" />
      </>
    ),
  },
];

function CardHead({ title, tag }: { title: string; tag: string }) {
  return (
    <div className="side-head">
      <b>{title}</b>
      <span>{tag}</span>
    </div>
  );
}

function Line({
  name,
  value,
  strong,
  diff,
  ok,
}: {
  name: string;
  value: string;
  strong?: boolean;
  diff?: boolean;
  ok?: boolean;
}) {
  const tone = strong ? " strong" : diff ? " diff" : ok ? " ok" : "";
  return (
    <div className={`side-line${tone}`}>
      <span>{name}</span>
      <span className="num">{value}</span>
    </div>
  );
}

export function ProcessSides() {
  return (
    <div className="sides">
      <div className="sides-top" aria-hidden="true">
        <span>Ти</span>
        <span>Клиентът</span>
      </div>
      <ol>
        {steps.map(({ by, date, title, text, card }) => (
          <li key={title} className={`turn by-${by}`}>
            <div className="side-text">
              <span className="side-who">
                {by === "firm" ? "Ти" : "Клиентът"}
              </span>
              <time className="num">{date}</time>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
            <div className="side-card">{card}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}
