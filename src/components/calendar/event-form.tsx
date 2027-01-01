"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState } from "react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, PanelSubmit } from "@/components/workspace/action-form";
import { useVertical } from "@/components/workspace/terms-provider";
import type { CalendarEventKind } from "@/db/schema";
import { saveEventAction } from "@/modules/calendar/actions";
import {
  maxOccurrences,
  repeatChoices,
  repeatingKinds,
  weekdayLabels,
} from "@/modules/calendar/recurrence";
import {
  eventKindLabel,
  eventKinds,
  personalKinds,
  maxReminderMinutes,
  reminderChoices,
  reminderLabel,
} from "@/modules/calendar/labels";

export type EventFormOptions = {
  projects: { id: string; name: string }[];
  proceedings: { id: string; projectId: string; label: string }[];
  team: { userId: string; name: string }[];
  currentUserId: string;
  portal: boolean;
};

export type EventFormValues = {
  id?: string;
  title?: string;
  kind?: CalendarEventKind;
  date?: string;
  time?: string;
  endTime?: string;
  location?: string | null;
  notes?: string | null;
  projectId?: string | null;
  proceedingId?: string | null;
  assigneeUserId?: string | null;
  clientVisible?: boolean;
  personal?: boolean;
  reminders?: number[];
  remindClient?: boolean;
  seriesId?: string | null;
};

/** One form for a new event and for editing one; `values.id` switches it to editing. */
export function EventForm({
  options,
  values = {},
  onDone,
}: {
  options: EventFormOptions;
  values?: EventFormValues;
  onDone?: () => void;
}) {
  const legal = useVertical() === "legal";
  const [kind, setKind] = useState<CalendarEventKind>(
    values.kind ?? (legal ? "hearing" : "meeting"),
  );
  const [projectId, setProjectId] = useState(values.projectId ?? "");
  const [clientVisible, setClientVisible] = useState(
    values.clientVisible ?? false,
  );
  const [personal, setPersonal] = useState(values.personal ?? false);
  const [repeat, setRepeat] = useState("none");
  // Only for the lawyer: no case, so nothing of a client's can be hidden from the team.
  const canBePersonal = legal && !projectId && personalKinds.includes(kind);
  const proceedings = options.proceedings.filter(
    (item) => item.projectId === projectId,
  );
  const reminders = new Set(
    values.reminders ?? (kind === "deadline" ? [1440, 10080] : [1440, 60]),
  );
  return (
    <ActionForm
      action={saveEventAction}
      success={values.id ? "Събитието е запазено" : "Събитието е добавено"}
      onSuccess={onDone}
      className="grid gap-5"
    >
      {values.id ? (
        <input type="hidden" name="eventId" value={values.id} />
      ) : null}
      <Field>
        <FieldLabel htmlFor="event-kind">Вид</FieldLabel>
        <FormSelect
          id="event-kind"
          name="kind"
          aria-label="Вид"
          value={kind}
          onChange={(next) => setKind(next as CalendarEventKind)}
          className="h-11"
          options={eventKinds.map((item) => ({
            value: item,
            label: eventKindLabel(item, legal),
          }))}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="event-title">Заглавие</FieldLabel>
        <Input
          id="event-title"
          name="title"
          required
          minLength={2}
          maxLength={200}
          defaultValue={values.title}
          className="h-11"
          placeholder={
            kind === "hearing"
              ? legal
                ? "Открито заседание"
                : "Оглед на място"
              : kind === "deadline"
                ? legal
                  ? "Отговор на исковата молба"
                  : "Предаване на чертежите"
                : "Среща с клиента"
          }
        />
      </Field>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field className="col-span-2 sm:col-span-1">
          <FieldLabel htmlFor="event-date">Дата</FieldLabel>
          <DatePicker
            id="event-date"
            name="date"
            required
            defaultValue={values.date}
            aria-label="Дата"
            className="h-11"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="event-time">Час</FieldLabel>
          <TimePicker
            id="event-time"
            name="time"
            defaultValue={values.time}
            aria-label="Час"
            className="h-11"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="event-end">До</FieldLabel>
          <TimePicker
            id="event-end"
            name="endTime"
            defaultValue={values.endTime}
            aria-label="До"
            className="h-11"
          />
        </Field>
      </div>
      <FieldDescription className="-mt-3">
        Без час събитието е за целия ден.
        {kind === "deadline"
          ? " За срок сложи часа, до който изтича, напр. 17:30."
          : ""}
      </FieldDescription>
      {!values.id && repeatingKinds.includes(kind) ? (
        <fieldset className="grid gap-4 border p-3">
          <legend className="px-1 text-sm font-medium">Повторение</legend>
          <div className="grid grid-cols-[1fr_5.5rem] gap-3">
            <Field>
              <FieldLabel htmlFor="event-repeat">Повтаря се</FieldLabel>
              <input type="hidden" name="repeat" value={repeat} />
              <FormSelect
                id="event-repeat"
                aria-label="Повтаря се"
                value={repeat}
                onChange={setRepeat}
                className="h-11"
                options={repeatChoices}
              />
            </Field>
            {repeat !== "none" ? (
              <Field>
                <FieldLabel htmlFor="event-interval">На всеки</FieldLabel>
                <Input
                  id="event-interval"
                  name="interval"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={30}
                  defaultValue={1}
                  className="h-11"
                />
              </Field>
            ) : null}
          </div>
          {repeat === "weeks" ? (
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">В кои дни</span>
              <div className="grid grid-cols-7 gap-1.5">
                {weekdayLabels.map((label, index) => (
                  <label
                    key={label}
                    className="flex h-10 cursor-pointer items-center justify-center border text-sm has-checked:border-ink has-checked:bg-ink has-checked:text-paper"
                  >
                    <input
                      type="checkbox"
                      name="weekday"
                      value={index}
                      className="sr-only"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <FieldDescription>
                Без избран ден: в деня на първото събитие.
              </FieldDescription>
            </div>
          ) : null}
          <Field>
            <FieldLabel htmlFor="event-until">Повтаря се до</FieldLabel>
            <DatePicker
              id="event-until"
              name="until"
              required={repeat !== "none"}
              aria-label="Повтаря се до"
              className="h-11"
            />
            <FieldDescription>
              {repeat === "none"
                ? "Избери как да се повтаря и до коя дата. Краят е задължителен."
                : `Последната дата. Най-много ${maxOccurrences} повторения.`}
            </FieldDescription>
          </Field>
        </fieldset>
      ) : null}
      {values.id && values.seriesId ? (
        <fieldset className="grid gap-2 border p-3">
          <legend className="px-1 text-sm font-medium">
            Повтаряща се среща
          </legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="scope"
              value="one"
              defaultChecked
              className="size-4 accent-primary"
            />
            Само тази
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="scope"
              value="following"
              className="size-4 accent-primary"
            />
            Тази и следващите
          </label>
        </fieldset>
      ) : null}
      <Field>
        <FieldLabel htmlFor="event-location">Място</FieldLabel>
        <Input
          id="event-location"
          name="location"
          maxLength={200}
          defaultValue={values.location ?? ""}
          className="h-11"
          placeholder={legal ? "СРС, зала 12" : "Адрес или онлайн"}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="event-project">
          {legal ? "Дело" : "Проект"}
        </FieldLabel>
        <input type="hidden" name="projectId" value={projectId} />
        <FormSelect
          id="event-project"
          aria-label={legal ? "Дело" : "Проект"}
          value={projectId || "__none"}
          onChange={(next) => setProjectId(next === "__none" ? "" : next)}
          className="h-11"
          options={[
            { value: "__none", label: `Без ${legal ? "дело" : "проект"}` },
            ...options.projects.map((project) => ({
              value: project.id,
              label: project.name,
            })),
          ]}
        />
      </Field>
      {proceedings.length ? (
        <Field>
          <FieldLabel htmlFor="event-proceeding">Производство</FieldLabel>
          <OptionalSelect
            id="event-proceeding"
            name="proceedingId"
            label="Производство"
            defaultValue={values.proceedingId ?? proceedings.at(-1)?.id ?? ""}
            empty="Без производство"
            options={proceedings.map((item) => ({
              value: item.id,
              label: item.label,
            }))}
          />
        </Field>
      ) : null}
      {canBePersonal ? (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="personal"
            checked={personal}
            onChange={(event) => setPersonal(event.target.checked)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <b className="font-medium">Лично</b>
            <br />
            <span className="text-muted-foreground">
              Виждаш го само ти. Колегите ти не го виждат.
            </span>
          </span>
        </label>
      ) : null}
      {canBePersonal && personal ? null : (
        <Field>
          <FieldLabel htmlFor="event-assignee">За кого</FieldLabel>
          <OptionalSelect
            id="event-assignee"
            name="assignee"
            label="За кого"
            defaultValue={
              values.id ? (values.assigneeUserId ?? "") : options.currentUserId
            }
            empty="Целия екип"
            options={options.team.map((person) => ({
              value: person.userId,
              label:
                person.userId === options.currentUserId
                  ? `${person.name} (ти)`
                  : person.name,
            }))}
          />
        </Field>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">
          {legal && ["hearing", "deadline", "meeting"].includes(kind)
            ? "Напомняне по имейл и на телефона"
            : "Напомняне по имейл"}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {reminderChoices.map((choice) => (
            <label
              key={choice.minutes}
              className="flex min-h-10 items-center gap-2 border px-3 text-sm has-checked:border-ink"
            >
              <input
                type="checkbox"
                name="reminder"
                value={choice.minutes}
                defaultChecked={reminders.has(choice.minutes)}
                className="size-4 accent-primary"
              />
              {choice.label}
            </label>
          ))}
          {legal ? (
            <OwnReminders
              initial={(values.reminders ?? []).filter(
                (minutes) =>
                  !reminderChoices.some((choice) => choice.minutes === minutes),
              )}
            />
          ) : null}
        </div>
      </fieldset>
      {projectId && options.portal ? (
        <fieldset className="grid gap-2 border-t pt-4">
          <legend className="sr-only">Клиентът</legend>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="clientVisible"
              checked={clientVisible}
              onChange={(event) => setClientVisible(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <b className="font-medium">Клиентът го вижда в портала</b>
              <br />
              <span className="text-muted-foreground">
                Например следващото заседание или среща с него. Вътрешните
                срокове остават скрити.
              </span>
            </span>
          </label>
          {clientVisible ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="remindClient"
                defaultChecked={values.remindClient ?? false}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <b className="font-medium">Напомни и на клиента</b>
                <br />
                <span className="text-muted-foreground">
                  Един имейл ден преди събитието.
                </span>
              </span>
            </label>
          ) : null}
        </fieldset>
      ) : null}
      <Field>
        <FieldLabel htmlFor="event-notes">Бележка</FieldLabel>
        <Textarea
          id="event-notes"
          name="notes"
          maxLength={4000}
          defaultValue={values.notes ?? ""}
          rows={3}
          placeholder="Какво да подготвим, кой какво носи…"
        />
      </Field>
      <PanelSubmit>{values.id ? "Запази" : "Добави в календара"}</PanelSubmit>
    </ActionForm>
  );
}

const reminderUnits = [
  { value: "1", label: "минути преди" },
  { value: "60", label: "часа преди" },
  { value: "1440", label: "дни преди" },
];

/** Reminders at a time of the lawyer's own, next to the ready ones: "45 минути преди". */
function OwnReminders({ initial }: { initial: number[] }) {
  const [own, setOwn] = useState(initial);
  const [count, setCount] = useState("");
  const [unit, setUnit] = useState("1");
  const minutes = Number(count) * Number(unit);
  const valid =
    Number.isInteger(minutes) && minutes >= 1 && minutes <= maxReminderMinutes;
  function add() {
    if (!valid) return;
    setOwn((current) => [...new Set([...current, minutes])]);
    setCount("");
  }
  return (
    <>
      {own.map((value) => (
        <label
          key={value}
          className="flex min-h-10 items-center gap-2 border px-3 text-sm has-checked:border-ink"
        >
          <input
            type="checkbox"
            name="reminder"
            value={value}
            defaultChecked
            className="size-4 accent-primary"
          />
          {reminderLabel(value)}
        </label>
      ))}
      {/* A number typed but not added still counts when the form is saved. */}
      {valid && !own.includes(minutes) ? (
        <input type="hidden" name="reminder" value={minutes} />
      ) : null}
      <div className="col-span-2 grid grid-cols-[5rem_minmax(0,1fr)_auto] gap-2">
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={Math.floor(maxReminderMinutes / Number(unit))}
          value={count}
          onChange={(event) => setCount(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
          aria-label="Свое напомняне"
          placeholder="45"
          className="h-10"
        />
        <FormSelect
          aria-label="Мярка"
          value={unit}
          onChange={setUnit}
          className="h-10"
          options={reminderUnits}
        />
        <Button
          type="button"
          variant="outline"
          className="h-10"
          isDisabled={!valid}
          onPress={add}
        >
          Добави
        </Button>
      </div>
    </>
  );
}

/** A select whose first choice ("Без …") posts an empty value. */
function OptionalSelect({
  id,
  name,
  label,
  defaultValue,
  empty,
  options,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  empty: string;
  options: { value: string; label: string }[];
}) {
  const [value, setValue] = useState(defaultValue || "__none");
  return (
    <>
      <input
        type="hidden"
        name={name}
        value={value === "__none" ? "" : value}
      />
      <FormSelect
        id={id}
        aria-label={label}
        value={value}
        onChange={setValue}
        className="h-11"
        options={[{ value: "__none", label: empty }, ...options]}
      />
    </>
  );
}
