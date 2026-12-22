"use client";

import { useEffect, useRef, useState } from "react";

/*
 * "За всяка работа, която започва с оферта.": each kind of work shows its own sample offer. While the
 * section passes, the scroll moves through them; from the first click on, the visitor chooses.
 */

const trades: {
  name: string;
  project: string;
  rows: [string, string][];
  total: string;
}[] = [
  {
    name: "Ремонти",
    project: "Баня, ж.к. Лозенец",
    rows: [
      ["Демонтаж и извозване", "820 €"],
      ["Хидроизолация", "640 €"],
      ["Плочки, 24 м²", "1 680 €"],
    ],
    total: "3 140 €",
  },
  {
    name: "Обзавеждане",
    project: "Кухня по мярка",
    rows: [
      ["Шкафове, 4,2 л.м.", "5 460 €"],
      ["Плот гранит", "1 754 €"],
      ["Монтаж", "720 €"],
    ],
    total: "7 934 €",
  },
  {
    name: "Интериор",
    project: "Апартамент, 82 м²",
    rows: [
      ["Заснемане и разпределение", "600 €"],
      ["3D визуализации, 6 броя", "900 €"],
      ["Чертежи за изпълнение", "1 100 €"],
    ],
    total: "2 600 €",
  },
  {
    name: "Сайтове",
    project: "Нов сайт за хотел",
    rows: [
      ["Дизайн и прототип", "2 900 €"],
      ["Разработка", "4 600 €"],
      ["Резервации", "1 600 €"],
    ],
    total: "9 100 €",
  },
  {
    name: "Реклама",
    project: "Кампания за пролетта",
    rows: [
      ["Идея и текстове", "750 €"],
      ["Банери, 12 размера", "480 €"],
      ["Управление, 2 месеца", "900 €"],
    ],
    total: "2 130 €",
  },
  {
    name: "Събития",
    project: "Сватба в Пловдив",
    rows: [
      ["Меню, 120 гости", "8 400 €"],
      ["Декор и цветя", "3 200 €"],
      ["Музика и озвучаване", "2 500 €"],
    ],
    total: "14 100 €",
  },
  {
    name: "Автосервизи",
    project: "Смяна на съединител",
    rows: [
      ["Комплект съединител", "310 €"],
      ["Труд, 6 часа", "240 €"],
      ["Масло и консумативи", "45 €"],
    ],
    total: "595 €",
  },
  {
    name: "Поддръжка",
    project: "Климатици в офис",
    rows: [
      ["Профилактика, 8 броя", "360 €"],
      ["Фреон и филтри", "140 €"],
      ["Второ посещение", "180 €"],
    ],
    total: "680 €",
  },
  {
    name: "Фотография",
    project: "Снимки за онлайн магазин",
    rows: [
      ["Снимачен ден", "450 €"],
      ["Обработка, 60 снимки", "420 €"],
      ["Видео, 30 секунди", "380 €"],
    ],
    total: "1 250 €",
  },
];

export function Trades() {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const chosen = useRef(false);

  useEffect(() => {
    const follow = () => {
      const box = ref.current?.getBoundingClientRect();
      if (chosen.current || !box) return;
      if (box.bottom < 0 || box.top > innerHeight) return;
      // From when the section is well in view until its first part has passed.
      const from = innerHeight * 0.25;
      const to = box.height * -0.4;
      const p = (from - box.top) / (from - to);
      setIndex(
        Math.max(0, Math.min(trades.length - 1, Math.floor(p * trades.length))),
      );
    };
    addEventListener("scroll", follow, { passive: true });
    return () => removeEventListener("scroll", follow);
  }, []);

  const choose = (next: number) => {
    chosen.current = true;
    setIndex(next);
  };
  const trade = trades[index];

  return (
    <section ref={ref} id="za-kogo" className="trades pad">
      <div>
        <h2>За всяка работа, която започва с оферта.</h2>
        <div className="trades-list" role="group" aria-label="Вид работа">
          {trades.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={i === index}
              onClick={() => choose(i)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="trades-stage">
        <div className="trades-sheet" key={trade.name}>
          <p>
            <span>{trade.name}</span>
            <span>Примерна оферта</span>
          </p>
          <h3>{trade.project}</h3>
          <dl>
            {trade.rows.map(([name, sum]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd className="num">{sum}</dd>
              </div>
            ))}
          </dl>
          <div className="trades-total">
            <span>Общо без ДДС</span>
            <b className="num">{trade.total}</b>
          </div>
        </div>
      </div>
    </section>
  );
}
