"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import {
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { useVertical } from "@/components/workspace/terms-provider";
import {
  EventForm,
  type EventFormOptions,
  type EventFormValues,
} from "@/components/calendar/event-form";
import {
  completeEventAction,
  deleteEventAction,
  postponeEventAction,
} from "@/modules/calendar/actions";
import {
  checkableKinds,
  eventKindLabel,
  eventKindSoftTone,
  eventKindTone,
  eventStatusLabel,
  reminderLabel,
  reminderRecipientLabels,
} from "@/modules/calendar/labels";
import type {
  CalendarEventKind,
  CalendarEventStatus,
  ReminderRecipient,
} from "@/db/schema";
import { cn } from "@/lib/utils";

/** What the calendar sends to the browser for one event; dates are already Sofia wall-clock strings. */
export type EventView = {
  id: string;
  kind: CalendarEventKind;
  title: string;
  location: string | null;
  notes: string | null;
  date: string;
  time: string | null;
  endTime: string | null;
  whenLabel: string;
  status: CalendarEventStatus;
  outcomeNote: string | null;
  clientVisible: boolean;
  personal: boolean;
  assigneeUserId: string | null;
  assigneeName: string | null;
  projectId: string | null;
  projectName: string | null;
  proceedingId: string | null;
  proceedingLabel: string | null;
  postponedToId: string | null;
  seriesId: string | null;
  fromCourt: boolean;
  reminders: {
    minutes: number;
    recipient: ReminderRecipient;
    state: "pending" | "sent" | "skipped" | "failed";
  }[];
};

const sheetClassName =
  "w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md";

export function KindTag({
  kind,
  className,
}: {
  kind: CalendarEventKind;
  className?: string;
}) {
  const legal = useVertical() === "legal";
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center px-2",
        legal
          ? `text-[0.8125rem] font-medium ${eventKindSoftTone[kind]}`
          : `border font-mono text-[0.72rem] tracking-[0.04em] uppercase ${eventKindTone[kind]}`,
        className,
      )}
    >
      {eventKindLabel(kind, legal)}
    </span>
  );
}

export function NewEventButton({
  options,
  defaults,
  label = "Ново събитие",
  variant = "default",
  initiallyOpen = false,
}: {
  options: EventFormOptions;
  defaults?: EventFormValues;
  label?: string;
  variant?: "default" | "outline";
  /** Opened by a link with `?new=…` ("+" on phones, the command palette); closing removes it from the address. */
  initiallyOpen?: boolean;
}) {
  const [open, setOpenState] = useState(initiallyOpen);
  const router = useRouter();
  const params = useSearchParams();
  function setOpen(value: boolean) {
    setOpenState(value);
    if (value || !params.has("new")) return;
    const next = new URLSearchParams(params);
    next.delete("new");
    next.delete("projectId");
    router.replace(`?${next}`, { scroll: false });
  }
  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant={variant}
        className="min-h-10 gap-2 px-4 font-semibold"
      >
        <Plus className="size-4" /> {label}
      </Button>
      <SheetContent side="right" className={sheetClassName}>
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="text-lg font-semibold">
            Ново събитие
          </SheetTitle>
        </SheetHeader>
        <div className="px-6 pb-8">
          <EventForm
            options={options}
            values={defaults}
            onDone={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </SheetTrigger>
  );
}

/** The "Ново събитие" sheet opened from somewhere else, such as a menu item. */
export function NewEventSheet({
  options,
  defaults,
  open,
  onOpenChange,
}: {
  options: EventFormOptions;
  defaults?: EventFormValues;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <SheetContent
      isOpen={open}
      onOpenChange={onOpenChange}
      side="right"
      className={sheetClassName}
    >
      <SheetHeader className="px-6 pt-6">
        <SheetTitle className="text-lg font-semibold">Ново събитие</SheetTitle>
      </SheetHeader>
      <div className="px-6 pb-8">
        <EventForm
          options={options}
          values={defaults}
          onDone={() => onOpenChange(false)}
        />
      </div>
    </SheetContent>
  );
}

/** A row in a list or a chip in the month grid; opens the event's sheet. */
export function EventItem({
  event,
  options,
  compact = false,
  inCase = false,
  initiallyOpen = false,
}: {
  event: EventView;
  options: EventFormOptions;
  compact?: boolean;
  /** On the case's own page: its name is already the page's title. */
  inCase?: boolean;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const router = useRouter();
  const params = useSearchParams();
  function onOpenChange(value: boolean) {
    setOpen(value);
    if (!value && params.get("event") === event.id) {
      const next = new URLSearchParams(params);
      next.delete("event");
      router.replace(`?${next}`, { scroll: false });
    }
  }
  const legal = useVertical() === "legal";
  const muted = event.status !== "scheduled";
  // Put off is not done: a law firm asked for no line through it.
  const struck = muted && !(legal && event.status === "postponed");
  return (
    <SheetTrigger isOpen={open} onOpenChange={onOpenChange}>
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          className={cn(
            "h-auto w-full justify-start gap-1 rounded-none px-1 py-0.5 text-left text-xs font-normal",
            event.kind === "deadline" && "text-late",
            event.kind === "hearing" && "font-semibold",
            muted && "opacity-60",
            struck && "line-through",
          )}
        >
          <span className="font-mono">{event.time ?? "•"}</span>{" "}
          <span className="truncate">{event.title}</span>
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className={cn(
            "grid h-auto w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:grid-cols-[4rem_minmax(0,1fr)_auto] items-start gap-3 rounded-none border-b px-0 py-3 text-left font-normal whitespace-normal hover:bg-muted/50",
            event.kind === "deadline" &&
              event.status === "scheduled" &&
              "bg-late/5",
          )}
        >
          <span
            className={cn(
              "pt-0.5 font-mono text-sm whitespace-nowrap max-sm:text-xs",
              event.kind === "deadline" && "font-semibold text-late",
            )}
          >
            {event.time ?? "цял ден"}
          </span>
          <span className="min-w-0">
            <span
              className={cn(
                "block font-semibold",
                muted && "opacity-60",
                struck && "line-through",
              )}
            >
              {event.title}
            </span>
            <span className="block text-sm text-muted-foreground">
              {[
                event.proceedingLabel ?? (inCase ? null : event.projectName),
                event.location,
                event.personal ? "Лично" : event.assigneeName,
              ]
                .filter(Boolean)
                .join(" · ")}
              {muted ? ` · ${eventStatusLabel(event, legal)}` : ""}
            </span>
          </span>
          <KindTag kind={event.kind} />
        </Button>
      )}
      <SheetContent side="right" className={sheetClassName}>
        <EventDetails
          event={event}
          options={options}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </SheetTrigger>
  );
}

/** One event's sheet opened from a calendar view, which keeps track of the open event itself. */
export function EventSheet({
  event,
  options,
  open,
  onOpenChange,
}: {
  event: EventView;
  options: EventFormOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <SheetContent
      isOpen={open}
      onOpenChange={onOpenChange}
      side="right"
      className={sheetClassName}
    >
      <EventDetails
        key={event.id}
        event={event}
        options={options}
        onClose={() => onOpenChange(false)}
      />
    </SheetContent>
  );
}

function EventDetails({
  event,
  options,
  onClose,
}: {
  event: EventView;
  options: EventFormOptions;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "postpone" | "done">(
    "view",
  );
  const legal = useVertical() === "legal";
  const finished =
    event.kind === "deadline" || (legal && checkableKinds.includes(event.kind))
      ? "Изпълнено"
      : "Проведено";
  const values: EventFormValues = {
    id: event.id,
    title: event.title,
    kind: event.kind,
    date: event.date,
    time: event.time ?? "",
    endTime: event.endTime ?? "",
    location: event.location,
    notes: event.notes,
    projectId: event.projectId,
    proceedingId: event.proceedingId,
    assigneeUserId: event.assigneeUserId,
    clientVisible: event.clientVisible,
    personal: event.personal,
    reminders: [
      ...new Set(
        event.reminders
          .filter((item) => item.recipient !== "client")
          .map((item) => item.minutes),
      ),
    ],
    remindClient: event.reminders.some((item) => item.recipient === "client"),
    seriesId: event.seriesId,
  };
  return (
    <>
      <SheetHeader className="px-6 pt-6">
        <div className="flex items-center gap-2">
          <KindTag kind={event.kind} />
          <span className="font-mono text-2xs text-muted-foreground uppercase">
            {eventStatusLabel(event, legal)}
          </span>
        </div>
        <SheetTitle className="text-xl font-bold tracking-tight">
          {event.title}
        </SheetTitle>
      </SheetHeader>
      <div className="grid gap-5 px-6 pb-8">
        {mode === "edit" ? (
          <EventForm options={options} values={values} onDone={onClose} />
        ) : mode === "postpone" ? (
          <ActionForm
            action={postponeEventAction}
            success="Отложено. Новото събитие е в календара."
            onSuccess={onClose}
            className="grid gap-4"
          >
            <input type="hidden" name="eventId" value={event.id} />
            <p className="text-sm text-muted-foreground">
              Това събитие се отбелязва като отложено и се създава ново, със
              същите {legal ? "дело" : "проект"}, място, хора и напомняния.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5 text-sm font-medium">
                Нова дата
                <DatePicker
                  name="date"
                  required
                  aria-label="Нова дата"
                  className="h-11"
                />
              </div>
              <div className="grid gap-1.5 text-sm font-medium">
                Час
                <TimePicker
                  name="time"
                  defaultValue={event.time ?? ""}
                  aria-label="Час"
                  className="h-11"
                />
              </div>
            </div>
            <label className="grid gap-1.5 text-sm font-medium">
              Защо е отложено
              <Textarea
                name="note"
                rows={2}
                maxLength={2000}
                placeholder={
                  legal
                    ? "Нередовно призоваване на ответника"
                    : "По молба на клиента"
                }
              />
            </label>
            {event.clientVisible && options.portal ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="notifyClient"
                  defaultChecked
                  className="size-4 accent-primary"
                />{" "}
                Уведоми клиента за новата дата
              </label>
            ) : null}
            <ActionSubmit className="h-11">Отложи</ActionSubmit>
          </ActionForm>
        ) : mode === "done" ? (
          <ActionForm
            action={completeEventAction}
            success={`Отбелязано като ${finished.toLowerCase()}`}
            onSuccess={onClose}
            className="grid gap-4"
          >
            <input type="hidden" name="eventId" value={event.id} />
            <label className="grid gap-1.5 text-sm font-medium">
              Какво стана (по желание)
              <Textarea
                name="note"
                rows={3}
                maxLength={2000}
                placeholder={
                  legal
                    ? "Приети са доказателства, разпитан е свидетел"
                    : "Огледът е направен"
                }
              />
            </label>
            {legal && event.kind === "hearing" && event.projectId ? (
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="reserved"
                  className="size-4 accent-primary"
                />{" "}
                Делото е обявено за решаване
              </label>
            ) : null}
            <ActionSubmit className="h-11">{finished}</ActionSubmit>
          </ActionForm>
        ) : (
          <>
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 border-y py-4 text-sm">
              <dt className="text-muted-foreground">Кога</dt>
              <dd className="font-medium">
                {event.whenLabel}
                {legal && event.fromCourt && event.status === "scheduled" ? (
                  <span className="block font-normal text-muted-foreground">
                    Датата е от ЕПЕП и се обновява сама.
                  </span>
                ) : null}
              </dd>
              {event.location ? (
                <>
                  <dt className="text-muted-foreground">Място</dt>
                  <dd>{event.location}</dd>
                </>
              ) : null}
              {event.projectName ? (
                <>
                  <dt className="text-muted-foreground">
                    {legal ? "Дело" : "Проект"}
                  </dt>
                  <dd>
                    <a
                      href={`/app/projects/${event.projectId}`}
                      className="text-blue hover:underline"
                    >
                      {event.projectName}
                    </a>
                  </dd>
                </>
              ) : null}
              {event.proceedingLabel ? (
                <>
                  <dt className="text-muted-foreground">Производство</dt>
                  <dd>{event.proceedingLabel}</dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">За кого</dt>
              <dd>
                {event.personal
                  ? "Лично, виждаш го само ти"
                  : (event.assigneeName ?? "Целия екип")}
              </dd>
              <dt className="text-muted-foreground">Напомняния</dt>
              <dd>
                {event.reminders.length
                  ? event.reminders.map((item) => (
                      <span
                        key={`${item.minutes}-${item.recipient}`}
                        className="block"
                      >
                        {reminderLabel(item.minutes)} ·{" "}
                        {reminderRecipientLabels[item.recipient].toLowerCase()}
                        {item.state === "sent" ? " ✓" : null}
                        {item.state === "skipped" ? (
                          <span className="text-muted-foreground">
                            {" "}
                            · пропуснато
                          </span>
                        ) : null}
                        {item.state === "failed" ? (
                          <span className="font-medium text-late">
                            {" "}
                            · не е изпратено
                          </span>
                        ) : null}
                      </span>
                    ))
                  : "Няма"}
              </dd>
              {event.clientVisible ? (
                <>
                  <dt className="text-muted-foreground">Клиентът</dt>
                  <dd>Вижда го в портала</dd>
                </>
              ) : null}
            </dl>
            {event.notes ? (
              <p className="whitespace-pre-wrap text-sm">{event.notes}</p>
            ) : null}
            {event.outcomeNote ? (
              <p className="border-l-2 border-ink pl-3 text-sm">
                <b>{eventStatusLabel(event, legal)}:</b> {event.outcomeNote}
              </p>
            ) : null}
            {event.status === "scheduled" ? (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  onPress={() => setMode("done")}
                  className="h-11"
                >
                  {finished}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onPress={() => setMode("postpone")}
                  className="h-11"
                >
                  Отложено за…
                </Button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onPress={() => setMode("edit")}
              >
                Редактирай
              </Button>
              <ConfirmDialog
                trigger={
                  <Button type="button" variant="outline" className="text-late">
                    {event.seriesId ? "Изтрий само тази" : "Изтрий"}
                  </Button>
                }
                title="Да изтрия ли събитието?"
                description={`„${event.title}“ ще изчезне от календара. Това не може да се върне.`}
                confirmLabel="Изтрий"
                action={deleteEventAction}
                fields={{ eventId: event.id }}
                success="Събитието е изтрито"
                onSuccess={onClose}
              />
              {event.seriesId ? (
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      className="text-late"
                    >
                      Изтрий тази и следващите
                    </Button>
                  }
                  title="Да изтрия ли тази и следващите?"
                  description={`„${event.title}“ ще изчезне от календара на тази дата и всички след нея.`}
                  confirmLabel="Изтрий"
                  action={deleteEventAction}
                  fields={{ eventId: event.id, scope: "following" }}
                  success="Събитията са изтрити"
                  onSuccess={onClose}
                />
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}
