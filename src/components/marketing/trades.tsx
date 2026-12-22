/*
 * "Каквото и да работиш…": who Pakto is for, told through the one thing every trade shares, the client
 * who wants something more. Static HTML; as a row reaches the middle of the screen its price fills with
 * green (scroll timeline in home.css) and it is simply green where that is unsupported or motion is reduced.
 */

/** Made-up requests and prices, one per trade. */
const trades = [
  ["Ремонти", "Може ли и подово отопление в банята?", "+620 €"],
  ["Обзавеждане", "Искаме още един шкаф до прозореца.", "+480 €"],
  ["Интериор", "Покажете ни и втори вариант за хола.", "+350 €"],
  ["Сайтове", "Трябва ни и версия на английски.", "+900 €"],
  ["Реклама", "Може ли и три кратки видеа?", "+540 €"],
  ["Събития", "Ще бъдем 140 гости, не 120.", "+1 400 €"],
  ["Автосервизи", "Сменете и накладките, ако са износени.", "+180 €"],
  ["Поддръжка", "Имаме още два климатика в склада.", "+90 €"],
  ["Фотография", "Искаме още двайсет обработени снимки.", "+160 €"],
] as const;

export function Trades() {
  return (
    <section id="za-kogo" className="trades pad">
      <div className="top">
        <h2>Каквото и да работиш, клиентът ще поиска още нещо.</h2>
        <p>
          Pakto е за всяка работа, която започва с оферта. Добавяш новото с цена
          и срок, клиентът одобрява и чак тогава започваш.
        </p>
      </div>
      <ul>
        {trades.map(([name, wish, price]) => (
          <li key={name}>
            <h3>{name}</h3>
            <p>„{wish}“</p>
            <b className="num">
              <span className="sr-only">Одобрено: </span>
              {price}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}
