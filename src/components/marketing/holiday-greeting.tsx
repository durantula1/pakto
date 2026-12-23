import { sofiaParts } from "@/lib/sofia-time";

/** Последният ден, в който се показва (по българско време). Страниците се обновяват на час. */
const LAST_DAY = "2027-01-01";

const copy = {
  ti: {
    title: "На Коледа телефонът може и да мълчи.",
    wish: "Екипът на Pakto ти пожелава весели и щастливи празници!",
  },
  vie: {
    title: "На Коледа телефонът може и да мълчи.",
    wish: "Екипът на Pakto Ви пожелава весели и щастливи празници!",
  },
};

export function HolidayGreeting({ voice = "ti" }: { voice?: "ti" | "vie" }) {
  if (sofiaParts(new Date()).date > LAST_DAY) return null;
  const t = copy[voice];
  return (
    <aside className="xmas pad" aria-label="Празнично пожелание">
      <p className="xmas-wish">{t.wish}</p>
      <p className="xmas-quiet">{t.title}</p>
    </aside>
  );
}
