"use client";

import {
  Fragment,
  startTransition,
  useEffect,
  useOptimistic,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";

import type { EventFormOptions } from "@/components/calendar/event-form";
import {
  EventSheet,
  KindTag,
  NewEventSheet,
  type EventView,
} from "@/components/calendar/event-sheet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { sofiaParts, weekday } from "@/lib/sofia-time";
import { cn } from "@/lib/utils";
import { moveEventAction } from "@/modules/calendar/actions";
import { HIDE_DONE_COOKIE } from "@/modules/calendar/config";
import {
  checkableKinds,
  eventKindBlockTone,
  eventKindLabel,
  eventKinds,
  eventStatusLabel,
  overdueBlockTone,
} from "@/modules/calendar/labels";
import {
  drawnSpan,
  emptyDayRuns,
  overlapColumns,
  shownHours,
  toMinutes,
  toTime,
} from "@/modules/calendar/layout";

/** Height of one hour in the week, in rem. */
const HOUR = 3.25;
/** A dragged event lands on a quarter of an hour. */
const STEP = 15;
const weekdayNames = ["Пон", "Вт", "Ср", "Чет", "Пет", "Съб", "Нед"];
const utc = (date: string) => new Date(`${date}T12:00:00Z`);
const longDay = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("bg-BG", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

type Move = { event: EventView; date: string; time: string };
type OpenEvent = (event: EventView) => void;

function rememberHideDone(hide: boolean) {
  document.cookie = `${HIDE_DONE_COOKIE}=${hide ? 1 : 0}; path=/app; max-age=31536000; samesite=lax`;
}

const remPx = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize);

/** The time an event gets when dragged `pixels` down, within its day. */
function draggedTime(event: EventView, pixels: number) {
  if (!event.time) return "";
  const { start, end } = drawnSpan(event);
  const shift = Math.round(((pixels / (HOUR * remPx())) * 60) / STEP) * STEP;
  return toTime(
    Math.max(
      0,
      Math.min(start + shift, 24 * 60 - STEP, 24 * 60 - (end - start)),
    ),
  );
}

function isOverdue(event: EventView, today: string) {
  return (
    event.status === "scheduled" &&
    event.date < today &&
    checkableKinds.includes(event.kind)
  );
}

/** Fill and strip of an event: its kind's colour; quiet when finished, full when overdue. */
function blockTone(event: EventView, today: string) {
  if (isOverdue(event, today)) return overdueBlockTone[event.kind];
  return cn(
    eventKindBlockTone[event.kind],
    event.status !== "scheduled" && "bg-muted text-muted-foreground",
  );
}

/** Done and cancelled are struck through; put off is not. */
const isStruck = (event: EventView) =>
  event.status === "done" || event.status === "cancelled";

const stateWord = (event: EventView, today: string) =>
  isOverdue(event, today)
    ? "Просрочено"
    : event.status === "scheduled"
      ? null
      : eventStatusLabel(event, true);

/**
 * A law firm's calendar: the week as days and hours on a wide screen and as a list on a phone, or the month.
 * Events are dragged to another day or time; whatever a court or a client depends on is confirmed first.
 */
export function LegalCalendar({
  view,
  days,
  month,
  today,
  now,
  events: saved,
  extra,
  options,
  openId,
  hideDoneInitially,
  mine,
}: {
  view: "week" | "month";
  days: string[];
  /** `YYYY-MM` of the shown month. */
  month: string;
  today: string;
  /** Sofia time when the page was made, `HH:MM`. */
  now: string;
  events: EventView[];
  /** An event opened by a link that is outside the shown days. */
  extra: EventView | null;
  options: EventFormOptions;
  openId: string | null;
  hideDoneInitially: boolean;
  mine: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [hideDone, setHideDone] = useState(hideDoneInitially);
  const [pending, setPending] = useState<Move | null>(null);
  const [slot, setSlot] = useState<{ date: string; time: string } | null>(null);
  const [slotOpen, setSlotOpen] = useState(false);
  const [events, showMove] = useOptimistic(saved, (current, move: Move) =>
    current.map((event) =>
      event.id === move.event.id
        ? {
            ...event,
            date: move.date,
            time: move.time || null,
            endTime:
              event.endTime && event.time && move.time
                ? toTime(
                    toMinutes(move.time) +
                      toMinutes(event.endTime) -
                      toMinutes(event.time),
                  )
                : null,
          }
        : event,
    ),
  );

  // The open event: by a press, or by a link (`?event=…`) also while the calendar is already on screen.
  const [shownId, setShownId] = useState(openId);
  const [sheetOpen, setSheetOpen] = useState(openId !== null);
  const [linkedId, setLinkedId] = useState(openId);
  if (openId !== linkedId) {
    setLinkedId(openId);
    if (openId) {
      setShownId(openId);
      setSheetOpen(true);
    }
  }
  const shown =
    saved.find((event) => event.id === shownId) ??
    (extra?.id === shownId ? extra : null);
  const open: OpenEvent = (event) => {
    setShownId(event.id);
    setSheetOpen(true);
  };
  function onSheetChange(value: boolean) {
    setSheetOpen(value);
    if (value || !params.has("event")) return;
    const next = new URLSearchParams(params);
    next.delete("event");
    router.replace(`?${next}`, { scroll: false });
  }

  const isDone = (event: EventView) =>
    event.status === "done" && checkableKinds.includes(event.kind);
  const doneCount = events.filter(isDone).length;
  const visible = hideDone ? events.filter((event) => !isDone(event)) : events;
  const byDay = new Map<string, EventView[]>();
  for (const event of [...visible].sort((a, b) =>
    (a.time ?? "").localeCompare(b.time ?? ""),
  ))
    byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A finger holds first, so scrolling over an event does not move it.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 300, tolerance: 8 },
    }),
  );

  function save({ event, date, time }: Move, scope: "one" | "following") {
    const send = (to: Move) => {
      const formData = new FormData();
      formData.set("eventId", to.event.id);
      formData.set("date", to.date);
      formData.set("time", to.time);
      formData.set("scope", scope);
      return moveEventAction(formData);
    };
    startTransition(async () => {
      showMove({ event, date, time });
      const result = await send({ event, date, time });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      const back = { event, date: event.date, time: event.time ?? "" };
      toast.success(
        `Преместено за ${shortDay.format(utc(date))}${time ? ` в ${time}` : ""}`,
        // A whole series was confirmed first, and its days may have crossed earlier ones.
        scope === "one"
          ? {
              action: {
                label: "Върни",
                onClick: () =>
                  startTransition(async () => {
                    const undone = await send(back);
                    if (undone.error) toast.error(undone.error);
                  }),
              },
            }
          : undefined,
      );
    });
  }

  function onDragEnd({ active, over, delta }: DragEndEvent) {
    const event = active.data.current?.event as EventView | undefined;
    const target = over?.data.current as
      { date: string; hours: boolean } | undefined;
    if (!event || !target) return;
    const time = target.hours
      ? draggedTime(event, delta.y)
      : (event.time ?? "");
    if (target.date === event.date && time === (event.time ?? "")) return;
    if (event.fromCourt) {
      toast.info(
        "Датата на това заседание идва от ЕПЕП. Ако съдът я промени, Pakto я обновява сам.",
      );
      return;
    }
    const move = { event, date: target.date, time };
    if (
      event.seriesId ||
      event.clientVisible ||
      event.kind === "hearing" ||
      event.kind === "deadline"
    )
      setPending(move);
    else save(move, "one");
  }

  const shared = { byDay, today, open };
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Цветове">
          {eventKinds.map((kind) => (
            <li key={kind} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn("h-4 w-3 border-l-4", eventKindBlockTone[kind])}
              />
              {eventKindLabel(kind, true)}
            </li>
          ))}
        </ul>
        <label className="flex min-h-9 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(event) => {
              setHideDone(event.target.checked);
              rememberHideDone(event.target.checked);
            }}
            className="size-4 accent-primary"
          />
          Скрий изпълнените{doneCount ? ` (${doneCount})` : ""}
        </label>
      </div>

      <DndContext
        id="legal-calendar"
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragEnd={onDragEnd}
      >
        {view === "week" ? (
          <>
            <WeekGrid
              {...shared}
              days={days}
              now={now}
              onSlot={(date, time) => {
                setSlot({ date, time });
                setSlotOpen(true);
              }}
            />
            <WeekList {...shared} days={days} />
          </>
        ) : (
          <MonthGrid {...shared} days={days} month={month} mine={mine} />
        )}
      </DndContext>

      {shown ? (
        <EventSheet
          event={shown}
          options={options}
          open={sheetOpen}
          onOpenChange={onSheetChange}
        />
      ) : null}
      {slot ? (
        <NewEventSheet
          key={`${slot.date}-${slot.time}`}
          options={options}
          defaults={{ ...slot, kind: "meeting" }}
          open={slotOpen}
          onOpenChange={setSlotOpen}
        />
      ) : null}
      <MoveDialog
        move={pending}
        onCancel={() => setPending(null)}
        onConfirm={(move, scope) => {
          setPending(null);
          save(move, scope);
        }}
      />
    </div>
  );
}

function moveNote({ event }: Move) {
  const notes = [];
  if (event.kind === "deadline")
    notes.push(
      "Местиш само записа в календара. Законовият срок не се променя.",
    );
  if (event.kind === "hearing")
    notes.push("Премести го само ако съдът е насрочил нова дата.");
  if (event.clientVisible) notes.push("Клиентът вижда новата дата в портала.");
  if (event.reminders.length) notes.push("Напомнянията се местят с него.");
  return notes.join(" ");
}

function MoveDialog({
  move,
  onCancel,
  onConfirm,
}: {
  move: Move | null;
  onCancel: () => void;
  onConfirm: (move: Move, scope: "one" | "following") => void;
}) {
  return (
    <DialogTrigger
      isOpen={move !== null}
      onOpenChange={(value) => {
        if (!value) onCancel();
      }}
    >
      <Dialog
        role="alertdialog"
        showCloseButton={false}
        className="sm:max-w-md"
      >
        {move ? (
          <>
            <DialogHeader>
              <DialogTitle>Да преместя ли „{move.event.title}“?</DialogTitle>
              <DialogDescription>
                <span className="mb-2 block font-medium text-ink">
                  {longDay.format(utc(move.event.date))}
                  {move.event.time ? `, ${move.event.time}` : ""} →{" "}
                  {longDay.format(utc(move.date))}
                  {move.time ? `, ${move.time}` : ""}
                </span>
                {moveNote(move)}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <DialogClose>Отказ</DialogClose>
              {move.event.seriesId ? (
                <Button
                  variant="outline"
                  onPress={() => onConfirm(move, "following")}
                >
                  Това и следващите
                </Button>
              ) : null}
              <Button onPress={() => onConfirm(move, "one")}>
                {move.event.seriesId ? "Само това" : "Премести"}
              </Button>
            </div>
          </>
        ) : null}
      </Dialog>
    </DialogTrigger>
  );
}

type ViewProps = {
  days: string[];
  byDay: Map<string, EventView[]>;
  today: string;
  open: OpenEvent;
};

/** An event in the week or the month that can be pressed or dragged. */
function EventBlock({
  event,
  today,
  open,
  hours = false,
  className,
  style,
  children,
}: {
  event: EventView;
  today: string;
  open: OpenEvent;
  /** In the hours of the week: it moves by quarters and shows the time it would get. */
  hours?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: ReactNode;
}) {
  const { listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: event.id,
    data: { event },
    disabled: event.status !== "scheduled",
  });
  const time =
    hours && transform ? draggedTime(event, transform.y) : event.time;
  const state = stateWord(event, today);
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      onClick={() => open(event)}
      title={[event.time, event.title, event.projectName, state]
        .filter(Boolean)
        .join(" · ")}
      style={{
        ...style,
        ...(transform
          ? { transform: `translate(${transform.x}px, ${transform.y}px)` }
          : {}),
      }}
      className={cn(
        "flex w-full min-w-0 cursor-pointer flex-col justify-start overflow-hidden border-l-4 px-1.5 py-0.5 text-left text-xs leading-snug select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        blockTone(event, today),
        isDragging && "z-30 cursor-grabbing opacity-90 ring-1 ring-ink",
        className,
      )}
    >
      <span className="sr-only">{eventKindLabel(event.kind, true)}: </span>
      <span className={cn("font-semibold", isStruck(event) && "line-through")}>
        {time ? (
          <span className="font-normal tabular-nums">{time} </span>
        ) : null}
        {event.title}
      </span>
      {state ? <span className="sr-only"> · {state}</span> : null}
      {children}
    </button>
  );
}

function DayDrop({
  date,
  hours = false,
  className,
  children,
  ...props
}: {
  date: string;
  hours?: boolean;
} & React.ComponentProps<"div">) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${hours ? "hours" : "day"}-${date}`,
    data: { date, hours },
  });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        className,
        isOver && "outline-2 -outline-offset-2 outline-blue",
      )}
      {...props}
    >
      {children}
    </div>
  );
}

const weekColumns = "grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]";

function WeekGrid({
  days,
  byDay,
  today,
  now: nowAtLoad,
  open,
  onSlot,
}: ViewProps & {
  now: string;
  onSlot: (date: string, time: string) => void;
}) {
  const [now, setNow] = useState(nowAtLoad);
  useEffect(() => {
    const timer = setInterval(
      () => setNow(sofiaParts(new Date()).time),
      60_000,
    );
    return () => clearInterval(timer);
  }, []);
  const all = days.flatMap((day) => byDay.get(day) ?? []);
  const { from, to } = shownHours(all);
  const hours = Array.from({ length: to - from }, (_, index) => from + index);
  const top = (minutes: number) => `${((minutes - from * 60) / 60) * HOUR}rem`;
  const hasAllDay = all.some((event) => !event.time);
  const dayTone = (day: string) =>
    day === today ? "bg-blue-tint/60" : weekday(day) > 4 ? "bg-paper/60" : "";

  return (
    <div className="border bg-card max-lg:hidden">
      <div className={cn(weekColumns, "border-b")}>
        <span />
        {days.map((day, index) => (
          <div
            key={day}
            aria-current={day === today ? "date" : undefined}
            className={cn(
              "flex items-center gap-2 border-l px-2 py-2",
              dayTone(day),
              day < today && "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid h-8 min-w-8 place-items-center text-lg font-bold tabular-nums",
                day === today && "bg-blue text-white",
              )}
            >
              {Number(day.slice(8))}
            </span>
            <span
              className={cn(
                "text-sm",
                day === today && "font-semibold text-blue",
              )}
            >
              {day === today ? "Днес" : weekdayNames[index]}
            </span>
          </div>
        ))}
      </div>
      {hasAllDay ? (
        <div className={cn(weekColumns, "border-b")}>
          <span className="px-1.5 py-1.5 text-right text-xs leading-tight text-muted-foreground">
            цял ден
          </span>
          {days.map((day) => (
            <DayDrop
              key={day}
              date={day}
              className={cn(
                "grid min-h-9 content-start gap-1 border-l p-1",
                dayTone(day),
              )}
            >
              {(byDay.get(day) ?? [])
                .filter((event) => !event.time)
                .map((event) => (
                  <EventBlock
                    key={event.id}
                    event={event}
                    today={today}
                    open={open}
                    className="relative"
                  >
                    <BlockDetail event={event} today={today} />
                  </EventBlock>
                ))}
            </DayDrop>
          ))}
        </div>
      ) : null}
      <div className={weekColumns}>
        <div
          className="relative"
          style={{ height: `${hours.length * HOUR}rem` }}
        >
          {hours.slice(1).map((hour) => (
            <span
              key={hour}
              className="absolute right-1.5 -translate-y-1/2 text-xs text-muted-foreground tabular-nums"
              style={{ top: top(hour * 60) }}
            >
              {toTime(hour * 60)}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const timed = (byDay.get(day) ?? []).filter((event) => event.time);
          const places = overlapColumns(timed);
          return (
            <DayDrop
              key={day}
              date={day}
              hours
              className={cn("relative border-l", dayTone(day))}
              // An empty place starts a new event there; "Ново събитие" does the same from the keyboard.
              onClick={(click) => {
                if (click.target !== click.currentTarget) return;
                const box = click.currentTarget.getBoundingClientRect();
                const minutes =
                  from * 60 +
                  Math.floor(
                    ((click.clientY - box.top) / box.height) * hours.length * 2,
                  ) *
                    30;
                onSlot(day, toTime(Math.min(minutes, 24 * 60 - 30)));
              }}
            >
              {hours.slice(1).map((hour) => (
                <span
                  key={hour}
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 border-t border-hairline"
                  style={{ top: top(hour * 60) }}
                />
              ))}
              {timed.map((event) => {
                const { start, end } = drawnSpan(event);
                const { column, columns } = places.get(event.id)!;
                return (
                  <EventBlock
                    key={event.id}
                    event={event}
                    today={today}
                    open={open}
                    hours
                    className="absolute"
                    style={{
                      top: top(start),
                      height: `calc(${((end - start) / 60) * HOUR}rem - 1px)`,
                      left: `calc(${(column / columns) * 100}% + 2px)`,
                      width: `calc(${100 / columns}% - 4px)`,
                    }}
                  >
                    <BlockDetail event={event} today={today} />
                  </EventBlock>
                );
              })}
              {day === today &&
              toMinutes(now) >= from * 60 &&
              toMinutes(now) <= to * 60 ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-ink before:absolute before:-top-[5px] before:-left-1 before:size-2 before:bg-ink"
                  style={{ top: top(toMinutes(now)) }}
                />
              ) : null}
            </DayDrop>
          );
        })}
      </div>
    </div>
  );
}

function BlockDetail({ event, today }: { event: EventView; today: string }) {
  const detail = [
    stateWord(event, today),
    event.projectName ?? (event.personal ? "Лично" : null),
    event.location,
  ].filter(Boolean);
  return detail.length ? (
    <span className="block opacity-80" aria-hidden>
      {detail.join(" · ")}
    </span>
  ) : null;
}

/** The same week below a wide screen: days under each other, the empty ones together on one line. */
function WeekList({ days, byDay, today, open }: ViewProps) {
  const runs = emptyDayRuns(days, (day) => byDay.has(day), today);
  return (
    <div className="grid gap-6 lg:hidden">
      {days.map((day) => {
        const items = byDay.get(day) ?? [];
        const run = runs.get(day);
        return (
          <Fragment key={day}>
            {run ? (
              <p className="-my-2 flex justify-between gap-3 text-sm text-muted-foreground">
                <span className="first-letter:uppercase">
                  {run.length === 1
                    ? shortDay.format(utc(day))
                    : `${shortDay.format(utc(day))} – ${shortDay.format(utc(run.at(-1)!))}`}
                </span>
                <span>нищо</span>
              </p>
            ) : null}
            {items.length || day === today ? (
              <section className="grid gap-1.5">
                <h3
                  className={cn(
                    "flex items-center justify-between gap-3 pb-1 font-semibold",
                    day === today
                      ? "bg-blue px-3 py-1.5 text-white"
                      : "border-b",
                    day < today && "text-muted-foreground",
                  )}
                >
                  <span className="first-letter:uppercase">
                    {day === today ? "Днес, " : ""}
                    {longDay.format(utc(day))}
                  </span>
                  <span className="text-sm font-normal">
                    {items.length || ""}
                  </span>
                </h3>
                {items.map((event) => (
                  <EventRow
                    key={event.id}
                    event={event}
                    today={today}
                    open={open}
                  />
                ))}
                {items.length ? null : (
                  <p className="py-2 text-sm text-muted-foreground">Нищо.</p>
                )}
              </section>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}

/** A row of the phone's week: coloured strip, time, title and two lines at most. */
function EventRow({
  event,
  today,
  open,
}: {
  event: EventView;
  today: string;
  open: OpenEvent;
}) {
  const state = stateWord(event, today);
  return (
    <button
      type="button"
      onClick={() => open(event)}
      className={cn(
        "grid min-h-14 w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-3 border-l-4 px-3 py-2.5 text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        blockTone(event, today),
      )}
    >
      <span className="text-sm leading-6 whitespace-nowrap tabular-nums">
        {event.time ?? "цял ден"}
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            "block leading-6 font-semibold",
            isStruck(event) && "line-through",
          )}
        >
          {event.title}
        </span>
        <span className="block text-sm opacity-80">
          {[
            state,
            event.projectName,
            event.proceedingLabel ?? event.location,
            event.personal ? "Лично" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <KindTag kind={event.kind} className="bg-transparent px-0 text-current" />
    </button>
  );
}

function MonthGrid({
  days,
  byDay,
  today,
  open,
  month,
  mine,
}: ViewProps & { month: string; mine: boolean }) {
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[44rem] grid-cols-7 border-t border-l bg-card">
        {weekdayNames.map((name) => (
          <div key={name} className="border-r border-b px-2 py-2 text-sm">
            {name}
          </div>
        ))}
        {days.map((day) => {
          const items = byDay.get(day) ?? [];
          const outside = day.slice(0, 7) !== month;
          const href = `/app/calendar?view=week&date=${day}${mine ? "&mine=1" : ""}`;
          return (
            <DayDrop
              key={day}
              date={day}
              className={cn(
                "grid min-h-28 min-w-0 content-start gap-0.5 border-r border-b p-1",
                outside && "bg-paper/60",
                day === today && "bg-blue-tint/60",
              )}
            >
              <Link
                href={href}
                aria-current={day === today ? "date" : undefined}
                className={cn(
                  "grid h-7 min-w-7 place-items-center justify-self-start px-1 text-sm tabular-nums",
                  outside && "text-muted-foreground",
                  day === today && "bg-blue font-bold text-white",
                )}
              >
                {Number(day.slice(8))}
              </Link>
              {items.slice(0, 4).map((event) => (
                <EventBlock
                  key={event.id}
                  event={event}
                  today={today}
                  open={open}
                  className="relative whitespace-nowrap"
                />
              ))}
              {items.length > 4 ? (
                <Link href={href} className="block px-1 text-xs text-blue">
                  още {items.length - 4}
                </Link>
              ) : null}
            </DayDrop>
          );
        })}
      </div>
    </div>
  );
}
