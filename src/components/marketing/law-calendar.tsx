"use client";

import { useEffect, useState } from "react";

import { lawTerm, today } from "./law-term";
import { PaperScene } from "./paper-scene";

/** The page is static, so until the browser knows today's date the days are only counted. */
const counted = [
  { at: 0, date: "Днес", text: "Присъда. Срокът за жалба е 15 дни." },
  { at: 8, date: "Ден 8", text: "Имейл до отговорника, 1 седмица преди." },
  { at: 14, date: "Ден 14", text: "Втори имейл, 1 ден преди." },
  { at: 15, date: "Ден 15", text: "Последният ден за жалбата." },
];

/** "Pakto брои дните вместо Вас.": the days leave one by one from today to the last day of the term. */
export function LawCalendar() {
  const [steps, setSteps] = useState(counted);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- today is known only in the browser
    setSteps(lawTerm(today()).steps);
  }, []);
  return (
    <section
      className="law-days"
      data-scene
      data-marks={steps.map(({ at }) => at).join()}
    >
      <div className="law-days-stage pad">
        <PaperScene kind="law-days" />
        <h2>Pakto брои дните вместо Вас.</h2>
        <p className="law-days-lead">
          Въвеждате началото и срока. Pakto изчислява последния ден и го мести,
          ако е почивен.
        </p>
        <ol>
          {steps.map(({ at, date, text }) => (
            <li key={at}>
              <b>{date}</b>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
