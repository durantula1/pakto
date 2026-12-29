"use client";

import { useMemo, useState } from "react";

import { DatePicker } from "@/components/ui/date-picker";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import {
  computeDeadline,
  deadlineTemplates,
  periodLabel,
  type DeadlineResult,
  type DeadlineTemplate,
  type DeadlineUnit,
} from "@/lib/legal-deadlines";

const dayFormat = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const longDay = (date: string) =>
  dayFormat
    .format(new Date(`${date}T12:00:00Z`))
    .replace(/\s+(\d{4})\s+г\./, " $1\u00a0г.");

/** The choices behind "Последен ден": which period, how long and from which day. */
export function useDeadline(initialTemplate = "") {
  // The day is chosen by the lawyer: a preset one would put a wrong deadline in the calendar.
  const [templateId, setTemplateId] = useState(initialTemplate);
  const [from, setFrom] = useState("");
  const [amount, setAmount] = useState(7);
  const [unit, setUnit] = useState<DeadlineUnit>("days");
  const template = deadlineTemplates.find((item) => item.id === templateId);
  const count = (start: string) =>
    start && templateId
      ? computeDeadline(
          start,
          template?.amount ?? amount,
          template?.unit ?? unit,
        )
      : null;
  const result = useMemo(
    () => count(from),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from, templateId, amount, unit],
  );
  return {
    templateId,
    setTemplateId,
    from,
    setFrom,
    amount,
    setAmount,
    unit,
    setUnit,
    template,
    result,
    count,
    title: template?.label ?? "Срок",
    fromLabel: template?.start ?? "Връчено на",
  };
}
export type DeadlineState = ReturnType<typeof useDeadline>;

/** "Какъв срок" with the custom length, and its article. */
export function DeadlineKindField({
  state,
  formal = false,
  only = () => true,
}: {
  state: DeadlineState;
  formal?: boolean;
  /** Leaves out the periods that do not fit the page. */
  only?: (template: DeadlineTemplate) => boolean;
}) {
  return (
    <>
      <div className="grid min-w-0 gap-1.5 font-medium">
        <span>Какъв срок</span>
        <FormSelect
          aria-label="Какъв срок"
          value={state.templateId}
          onChange={state.setTemplateId}
          placeholder={formal ? "Изберете срок" : "Избери срок"}
          className="h-auto min-h-11 py-2 whitespace-normal *:data-[slot=select-value]:line-clamp-3"
          options={[
            ...deadlineTemplates.filter(only).map((item) => ({
              value: item.id,
              label: `${item.group.split(" ")[0]} · ${item.label} (${periodLabel(item.amount, item.unit)})`,
            })),
            { value: "custom", label: "Друг срок…" },
          ]}
        />
      </div>
      {state.templateId === "custom" ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="grid min-w-0 gap-1.5 font-medium">
            Колко
            <Input
              type="number"
              min={1}
              max={365}
              value={state.amount}
              onChange={(event) =>
                state.setAmount(
                  Math.min(365, Math.max(1, Number(event.target.value) || 1)),
                )
              }
              className="h-11"
            />
          </label>
          <div className="grid min-w-0 gap-1.5 font-medium">
            <span>В</span>
            <FormSelect
              aria-label="Мерна единица"
              value={state.unit}
              onChange={(next) => state.setUnit(next as DeadlineUnit)}
              className="h-11"
              options={[
                { value: "days", label: "дни" },
                { value: "weeks", label: "седмици" },
                { value: "months", label: "месеца" },
              ]}
            />
          </div>
        </div>
      ) : state.template ? (
        <p className="text-muted-foreground">{state.template.basis}</p>
      ) : null}
    </>
  );
}

export function DeadlineFromField({
  state,
  min,
}: {
  state: DeadlineState;
  min?: string;
}) {
  return (
    <div className="grid min-w-0 gap-1.5 font-medium">
      <span>{state.fromLabel}</span>
      <DatePicker
        value={state.from}
        min={min}
        max="today"
        onChange={state.setFrom}
        aria-label={state.fromLabel}
        className="h-11"
      />
    </div>
  );
}

export function daysUntil(due: string, today: string) {
  return Math.round(
    (Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
}

/** "Последен ден" in large type, and why it is that day. */
export function DeadlineResultBox({
  result,
  today,
  reminders = true,
  formal = false,
}: {
  result: DeadlineResult;
  today: string;
  /** Says when the reminders go out; off where nothing is saved. */
  reminders?: boolean;
  formal?: boolean;
}) {
  const left = daysUntil(result.due, today);
  return (
    <div
      className="grid gap-1 border border-ink bg-card p-4"
      aria-live="polite"
    >
      <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
        Последен ден
      </span>
      <b className="text-2xl tracking-tight text-late first-letter:uppercase">
        {longDay(result.due)}
      </b>
      {result.moved.length ? (
        <span className="text-muted-foreground">
          Изтичаше на {longDay(result.nominal)}:{" "}
          {result.moved.map((item) => item.reason).join(", ")}. Пренесено на
          следващия работен ден.
        </span>
      ) : null}
      {left < 0 ? (
        <span className="font-medium text-late">Срокът вече е изтекъл.</span>
      ) : left <= 1 ? (
        <span className="font-medium text-late">
          Изтича {left === 0 ? "днес" : "утре"}.
          {reminders ? " Напомнянето ще тръгне веднага след запазване." : ""}
        </span>
      ) : reminders && left < 7 ? (
        <span className="text-muted-foreground">
          До срока има по-малко от седмица: напомнянето отпреди седмица тръгва
          веднага, другото е ден преди срока.
        </span>
      ) : reminders ? (
        <span className="text-muted-foreground">
          Ще напомним седмица и ден по-рано.
        </span>
      ) : null}
      <span className="text-xs text-muted-foreground">
        {formal ? "Проверете" : "Провери"} за отработни съботи и извънредни
        почивни дни, обявени от Министерския съвет.
      </span>
    </div>
  );
}

/** The note kept with a saved deadline: the article, the starting day and why it moved. */
export function deadlineNotes(
  state: DeadlineState,
  start: string,
  result: DeadlineResult,
) {
  return `${state.template ? `${state.template.basis}. ` : ""}${state.fromLabel} ${longDay(start)}${result.moved.length ? ` Изтичаше на ${longDay(result.nominal)} (${result.moved.map((item) => item.reason).join(", ")}), пренесено на следващия работен ден.` : ""}`;
}
