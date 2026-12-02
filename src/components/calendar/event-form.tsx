"use client";

import { useState } from "react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { useVertical } from "@/components/workspace/terms-provider";
import type { CalendarEventKind } from "@/db/schema";
import { saveEventAction } from "@/modules/calendar/actions";
import {
  eventKindLabel,
  eventKinds,
  reminderChoices,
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
  reminders?: number[];
  remindClient?: boolean;
};

export const selectClassName =
  "h-11 w-full border border-input bg-background px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50";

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
        <select
          id="event-kind"
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value as CalendarEventKind)}
          className={selectClassName}
        >
          {eventKinds.map((item) => (
            <option key={item} value={item}>
              {eventKindLabel(item, legal)}
            </option>
          ))}
        </select>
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
          <Input
            id="event-date"
            name="date"
            type="date"
            required
            defaultValue={values.date}
            className="h-11"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="event-time">Час</FieldLabel>
          <Input
            id="event-time"
            name="time"
            type="time"
            defaultValue={values.time}
            className="h-11"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="event-end">До</FieldLabel>
          <Input
            id="event-end"
            name="endTime"
            type="time"
            defaultValue={values.endTime}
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
        <select
          id="event-project"
          name="projectId"
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className={selectClassName}
        >
          <option value="">Без {legal ? "дело" : "проект"}</option>
          {options.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </Field>
      {proceedings.length ? (
        <Field>
          <FieldLabel htmlFor="event-proceeding">Производство</FieldLabel>
          <select
            id="event-proceeding"
            name="proceedingId"
            defaultValue={values.proceedingId ?? proceedings.at(-1)?.id ?? ""}
            className={selectClassName}
          >
            <option value="">Без производство</option>
            {proceedings.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field>
        <FieldLabel htmlFor="event-assignee">За кого</FieldLabel>
        <select
          id="event-assignee"
          name="assignee"
          defaultValue={
            values.id ? (values.assigneeUserId ?? "") : options.currentUserId
          }
          className={selectClassName}
        >
          <option value="">Целия екип</option>
          {options.team.map((person) => (
            <option key={person.userId} value={person.userId}>
              {person.name}
              {person.userId === options.currentUserId ? " (ти)" : ""}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">
          Напомняне по имейл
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
      <ActionSubmit className="h-11">
        {values.id ? "Запази" : "Добави в календара"}
      </ActionSubmit>
    </ActionForm>
  );
}
