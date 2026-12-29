import type { Metadata } from "next";
import { connection } from "next/server";

import "../../site.css";

import { InterestTool } from "@/components/marketing/tools/interest-tool";
import { ToolPage } from "@/components/marketing/tools/tool-page";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { listLegalRates } from "@/modules/interest/rates";

export const metadata: Metadata = {
  title: "Калкулатор на законна лихва",
  description:
    "Законна лихва по чл. 86 ЗЗД по полугодия, с частични плащания и справка за печат. Процентите от 2005 г. до днес са вътре.",
  alternates: { canonical: "/advokati/kalkulator-lihva" },
};

const questions = [
  {
    q: "Колко е законната лихва?",
    a: "От 1 януари 2026 г. тя е лихвата на ЕЦБ по основните операции по рефинансиране плюс 8 процентни пункта. До края на 2025 г. беше основният лихвен процент на БНБ плюс 10 процентни пункта. Процентът се определя за всяко полугодие според стойността на 1 януари и 1 юли.",
  },
  {
    q: "Как се смята за един ден?",
    a: "Дневната лихва е 1/360 от годишния процент. Калкулаторът брои всеки ден от началната до крайната дата, включително, и смята всяко полугодие с неговия процент.",
  },
  {
    q: "Какво става, ако длъжникът е платил част?",
    a: "Когато плащането не стига за всичко, с него се погасяват първо разноските, след това лихвите и накрая главницата (чл. 76, ал. 2 ЗЗД). Денят на плащането се смята върху стария остатък, а от следващия ден лихвата тече върху новия.",
  },
  {
    q: "Мога ли да смятам в левове?",
    a: "Да. Изберете „лв.“ за вземане, което е било в левове. Сумата не се превалутира, сметката остава във валутата, която сте избрали.",
  },
];

/** The rates come from the database, so the page is rendered for each visit. */
export default async function InterestToolPage() {
  await connection();
  const rates = await listLegalRates();
  return (
    <ToolPage
      path="/advokati/kalkulator-lihva"
      name="Калкулатор на законна лихва"
      printTitle="Справка за законна лихва"
      title="Колко е законната лихва?"
      text="Въведете главницата и периода. Добавете плащанията, ако длъжникът е платил на части, и отпечатайте справката."
      questions={questions}
      other={{
        href: "/advokati/kalkulator-srok",
        label: "Калкулатор на срокове",
      }}
    >
      <InterestTool rates={rates} today={sofiaTodayIso()} />
    </ToolPage>
  );
}
