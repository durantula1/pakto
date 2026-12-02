"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "01 / Проблемът" on /advokati: four everyday situations of a law firm, each with what happens
 * today and the same moment in Pakto. It scrolls sideways like "Процес" on the home page and uses
 * the same styles (`.hz`, `.panel`, `.ui` in site.css); on phones the panels stack.
 */
const situations = [
  {
    title: "„Сроковете са ми в тефтера.“",
    before: "Броите дните на ръка и се надявате да видите реда навреме.",
    after:
      "Въвеждате датата на връчване. Pakto изчислява последния ден, мести го след почивните дни и Ви пише седмица и ден преди него.",
    head: ["Изчисли срок", "срок", "late"],
    rows: [
      ["Връчено", "10.11.2026"],
      ["Срок", "1 месец"],
      ["Напомняне", "03.12 и 09.12"],
      ["Изтича", "чет, 10.12.2026", "b"],
    ],
  },
  {
    title: "„Клиентът пак звъни: има ли нещо ново?“",
    before: "Обяснявате по телефона за пети път кога е следващото заседание.",
    after:
      "Клиентът отваря личния си линк и вижда заседанието, документите и хонорара, които сте му споделили.",
    head: ["Вашето дело", "личен линк", "b"],
    rows: [
      ["Следващо заседание", "14.01, 10:30"],
      ["Съд", "СРС, зала 12"],
      ["Документ за Вас", "Протокол 26.11.pdf"],
      ["Хонорар за потвърждение", "1 800 €", "b"],
    ],
  },
  {
    title: "„Протоколът е някъде в пощата.“",
    before: "Търсите между имейли, флашки и папка „Сканирани“ на бюрото.",
    after:
      "Всеки документ е в папка на делото, с версиите си. Снимате от телефона в съда, а клиентът качва своите сам.",
    head: ["Файлове · гр.д. 1482/2026", "досие", ""],
    rows: [
      ["Искове и жалби", "6"],
      ["Протоколи", "4"],
      ["Доказателства", "11"],
      ["Цялото дело", "ZIP", "b"],
    ],
  },
  {
    title: "„Кой колега ходи утре в Районния?“",
    before: "Питате в груповия чат и чакате някой да отговори.",
    after:
      "Всяко заседание има отговорник. В 7:30 всеки получава по имейл своите заседания и сроковете до 7 дни.",
    head: ["Днес и утре · 7:30", "имейл", "b"],
    rows: [
      ["09:30 СРС, зала 12", "адв. Стоянова"],
      ["11:00 СГС, зала 6", "адв. Колев"],
      ["14:00 Среща с клиент", "адв. Стоянова"],
      ["Срок: становище", "изтича днес", "b"],
    ],
  },
] as const;

export function LegalProblems() {
  const hzRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(1);

  useEffect(() => {
    const onScroll = () => {
      const hz = hzRef.current;
      const track = trackRef.current;
      const stick = stickRef.current;
      if (!hz || !track || !stick) return;
      if (innerWidth <= 768) {
        track.style.transform = "";
        return;
      }
      const total = hz.offsetHeight - stick.offsetHeight;
      const p = Math.max(
        0,
        Math.min(1, -hz.getBoundingClientRect().top / total),
      );
      const max = track.scrollWidth - innerWidth;
      track.style.transform = `translate3d(${-p * max}px,0,0)`;
      stick.style.setProperty("--p", String(p));
      setStep(Math.min(4, Math.floor(p * 3.999) + 1));
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    onScroll();
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div ref={hzRef} className="hz">
      <div ref={stickRef} className="stick">
        <div className="hd pad mono">
          <span>Един ден в кантората</span>
          <div className="bar">
            <i />
          </div>
          <span>{step} / 4</span>
        </div>
        <div ref={trackRef} className="track">
          {situations.map((item, index) => (
            <div className="panel" key={item.title}>
              <div>
                <div className="big">0{index + 1}</div>
                <h3>{item.title}</h3>
                <p className="lp-before">
                  <span>Днес</span>
                  <s>{item.before}</s>
                </p>
                <p className="lp-after">
                  <span>С Pakto</span>
                  {item.after}
                </p>
              </div>
              <div className="ui" aria-hidden="true">
                <div className="uh">
                  <b>{item.head[0]}</b>
                  <span className={`tag ${item.head[2]}`}>{item.head[1]}</span>
                </div>
                {item.rows.map((row) =>
                  row.length === 3 ? (
                    <div className="ur lp-key" key={row[0]}>
                      <b>{row[0]}</b>
                      <b>{row[1]}</b>
                    </div>
                  ) : (
                    <div className="ur" key={row[0]}>
                      <span>{row[0]}</span>
                      <span>{row[1]}</span>
                    </div>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
