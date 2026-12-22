/**
 * "Един обикновен ден в кантората." on /advokati: three everyday situations, each with what happens
 * today and the same moment in Pakto. Static HTML: "today" is crossed out as the row scrolls in
 * (law.css). The small screens reuse `.ui` from site.css.
 */
const situations = [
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
  return (
    <ul className="law-day pad">
      {situations.map((item) => (
        <li key={item.title}>
          <div>
            <h3>{item.title}</h3>
            <p>
              <s>{item.before}</s>
            </p>
            <p>{item.after}</p>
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
        </li>
      ))}
    </ul>
  );
}
