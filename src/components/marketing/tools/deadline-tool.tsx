"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import {
  DeadlineFromField,
  DeadlineKindField,
  DeadlineResultBox,
  daysUntil,
  deadlineNotes,
  longDay,
  useDeadline,
} from "@/components/cases/deadline-fields";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { DatePicker } from "@/components/ui/date-picker";
import { keepDeadlineDraft } from "@/lib/deadline-draft";
import { electronicService } from "@/lib/legal-deadlines";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { cn } from "@/lib/utils";

/** "Изчислете срок" without an account: the same counting as in the case, with the article and why the day moved. */
export function DeadlineTool() {
  const state = useDeadline("appeal");
  const [electronic, setElectronic] = useState(false);
  const [sent, setSent] = useState("");
  const [opened, setOpened] = useState("");
  // Used only once a result is shown, so the static page never prints an old day.
  const [today] = useState(() => sofiaTodayIso());

  // Only civil deadlines run from an electronic message under чл. 41а ГПК; the rest from their own day.
  const viaMessage = electronic && !state.template?.start;
  const service =
    viaMessage && sent && !(opened && opened < sent)
      ? electronicService(sent, opened || null)
      : null;
  const start = viaMessage ? (service?.served ?? "") : state.from;
  const result = start ? state.count(start) : null;

  function keep() {
    if (!result) return;
    keepDeadlineDraft({
      title: state.title,
      due: result.due,
      notes: viaMessage
        ? `${state.template ? `${state.template.basis}. ` : ""}Връчено на ${longDay(start)} (чл. 41а ГПК).`
        : deadlineNotes(state, start, result),
    });
  }

  return (
    <section
      aria-label="Калкулатор"
      className="grid gap-5 border border-ink bg-card p-5 text-[0.9375rem] sm:p-8"
    >
      <DeadlineKindField state={state} formal />
      {state.template?.start ? null : (
        <div
          role="radiogroup"
          aria-label="Как е връчено"
          className="grid grid-cols-2 border border-ink"
        >
          {[
            { value: false, label: "На ръка или по пощата" },
            { value: true, label: "Електронно съобщение" },
          ].map((item) => (
            <button
              key={String(item.value)}
              type="button"
              role="radio"
              aria-checked={electronic === item.value}
              onClick={() => setElectronic(item.value)}
              className={cn(
                "min-h-11 px-3 py-2 text-sm font-medium",
                electronic === item.value
                  ? "bg-ink text-paper"
                  : "bg-card hover:bg-muted",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {viaMessage ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-1.5 font-medium">
              <span>Изпратено на</span>
              <DatePicker
                value={sent}
                max="today"
                onChange={setSent}
                aria-label="Изпратено на"
                className="h-11"
              />
            </div>
            <div className="grid content-start gap-1.5 font-medium">
              <span>
                Отворено на{" "}
                <span className="font-normal text-muted-foreground">
                  · ако е отворено
                </span>
              </span>
              <DatePicker
                value={opened}
                max="today"
                onChange={setOpened}
                aria-label="Отворено на"
                className="h-11"
              />
            </div>
          </div>
          {sent && opened && opened < sent ? (
            <p role="alert" className="text-late">
              Отварянето е преди изпращането. Проверете датите.
            </p>
          ) : null}
          {service ? (
            <div className="grid gap-1 border-l-2 border-blue pl-3">
              <p>
                Смята се за връчено на <b>{longDay(service.served)}</b>
              </p>
              <p className="text-sm text-muted-foreground">
                {service.how === "opened"
                  ? "Денят, в който е отворено (чл. 41а, ал. 1 ГПК)."
                  : "Първият ден след 7-те дни от изпращането (чл. 41а, ал. 1 ГПК)."}
              </p>
              {service.unsure ? (
                <p className="text-sm text-warn">
                  Седмият ден е почивен ({service.unsure.reason}). Някои
                  съдилища броят връчването от по-късен ден. Показваме
                  по-ранната дата.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <DeadlineFromField state={state} />
      )}
      {result ? (
        <>
          <DeadlineResultBox
            result={result}
            today={today}
            reminders={false}
            formal
          />
          {daysUntil(result.due, today) >= 0 ? (
            <div className="grid gap-3 border-t pt-5 sm:flex sm:items-center sm:justify-between print:hidden">
              <p className="text-sm text-muted-foreground sm:max-w-xs">
                Запазете срока и Pakto ще Ви напомни седмица и ден по-рано.
              </p>
              <span onClickCapture={keep} className="contents">
                <LegalSignupLink className="mf-when-out btn p">
                  Запазете в Pakto <ArrowRight className="size-4" />
                </LegalSignupLink>
                <Link href="/app" className="mf-when-in btn p">
                  Запазете в Pakto <ArrowRight className="size-4" />
                </Link>
              </span>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
