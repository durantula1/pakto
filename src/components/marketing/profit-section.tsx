/**
 * "Оферти" on the homepage: offers are an optional module, shown by what makes them worth it. A supplier
 * raises a price and Pakto shows which sent offers now earn less, with one button for a version with the
 * new prices. A static picture (no JS) in the site's style.
 */
const steps = [
  [
    "Качваш новите цени от доставчика",
    "Файл с код и цена. Pakto сам намира кой материал от Каталога е поскъпнал.",
  ],
  [
    "Виждаш колко по-малко ще спечелиш",
    "Например: „В 7 оферти печелиш с 2 840 € по-малко“. За всяка оферта поотделно.",
  ],
  [
    "Пращаш на клиента оферта с новите цени",
    "С един бутон Pakto подготвя нова версия. Преглеждаш я и я изпращаш. Клиентът вижда какво се е променило, ред по ред.",
  ],
] as const;

const prices = [
  ["Климатик 12000 BTU", "612", "689"],
  ["Климатик 18000 BTU", "854", "931"],
  ["Тръба Cu 1/4″, м", "3,10", "3,10"],
] as const;

const offers = [
  ["Оферта ОФ-0142 · Лозенец", "231"],
  ["Оферта ОФ-0139 · Младост", "462"],
] as const;

export function ProfitSection({ num }: { num: string }) {
  return (
    <section id="oferti" className="sec">
      <div className="g12 sh">
        <div className="num lbl">{num}</div>
        <h2 className="rv">Оферти, които пазят печалбата.</h2>
        <p className="rv">
          Ако работиш с оферти: позиции от Каталога, отстъпки и ДДС, версии,
          които не се променят след изпращане. Когато доставчикът вдигне цена,
          виждаш в кои изпратени оферти печелиш по-малко и с колко.
        </p>
      </div>
      <div className="g12 profit">
        <ol className="profit-steps rv">
          {steps.map(([title, text], index) => (
            <li key={title}>
              <span className="k mono">{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
          <li>
            <span className="k mono" aria-hidden="true">
              ·
            </span>
            <p>
              Цените, на които купуваш, виждаш само ти и хората с достъп до
              Финанси. Клиентът не ги вижда.
            </p>
          </li>
        </ol>
        <div
          className="profit-demo rv"
          role="img"
          aria-label="Пример: два климатика поскъпват, в 7 оферти печалбата е с 2 840 € по-малка, бутон „Прати новите цени“"
        >
          <div className="pd-head">
            <span className="lbl">Нови цени от доставчика</span>
            <span className="pd-tag mono">Качени</span>
          </div>
          {prices.map(([name, from, to]) => (
            <div className="pd-row" key={name}>
              <span>{name}</span>
              <span className="mono">
                {from} →{" "}
                <b className={from === to ? undefined : "up"}>{to} €</b>
              </span>
            </div>
          ))}
          <div className="pd-total">
            <span className="lbl">По-малка печалба</span>
            <div>
              <b>7 оферти</b>
              <b className="mono">−2 840 €</b>
            </div>
          </div>
          {offers.map(([name, loss]) => (
            <div className="pd-row" key={name}>
              <span>{name}</span>
              <span className="mono up">−{loss} €</span>
            </div>
          ))}
          <div className="pd-row pd-cta">
            <span className="btn p">Прати новите цени</span>
          </div>
        </div>
      </div>
    </section>
  );
}
