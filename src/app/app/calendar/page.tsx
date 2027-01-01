import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Fragment } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { EventItem, NewEventButton } from "@/components/calendar/event-sheet";
import { LegalCalendar } from "@/components/calendar/legal-calendar";
import { FeedPanel } from "@/components/calendar/feed-panel";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { addDays, sofiaParts, sofiaToUtc, weekday } from "@/lib/sofia-time";
import { cn } from "@/lib/utils";
import { HIDE_DONE_COOKIE } from "@/modules/calendar/config";
import { emptyDayRuns } from "@/modules/calendar/layout";
import {
  getEvent,
  hasActiveFeed,
  listEvents,
} from "@/modules/calendar/queries";
import { eventFormOptions, toEventView } from "@/modules/calendar/view";
import { isUuid } from "@/lib/uuid";

export const metadata: Metadata = { title: "Календар" };

const monthTitle = new Intl.DateTimeFormat("bg-BG", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayTitle = new Intl.DateTimeFormat("bg-BG", {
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
const weekdays = ["Пон", "Вт", "Ср", "Чет", "Пет", "Съб", "Нед"];

function utcDate(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

export default async function CalendarPage({
  searchParams,
}: PageProps<"/app/calendar">) {
  const [context, query] = await Promise.all([
    requireTenantContext(),
    searchParams,
  ]);
  const legal = context.features.vertical === "legal";
  const hideDone =
    legal && (await cookies()).get(HIDE_DONE_COOKIE)?.value === "1";
  const today = sofiaTodayIso();
  const view = query.view === "month" ? "month" : "week";
  const mine = query.mine === "1";
  const anchor =
    typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : today;
  const openId =
    typeof query.event === "string" && isUuid(query.event) ? query.event : null;

  const newKind =
    query.new === "hearing" ||
    query.new === "deadline" ||
    query.new === "meeting"
      ? query.new
      : null;
  const newProjectId =
    typeof query.projectId === "string" && isUuid(query.projectId)
      ? query.projectId
      : null;

  // Week: Monday to Sunday of the anchor. Month: the Monday before the 1st to the Sunday after the last day.
  const weekStart = addDays(anchor, -weekday(anchor));
  const monthFirst = `${anchor.slice(0, 7)}-01`;
  const gridStart = addDays(monthFirst, -weekday(monthFirst));
  const nextMonthFirst = addDays(monthFirst, 32).slice(0, 7) + "-01";
  const gridEnd = addDays(nextMonthFirst, (7 - weekday(nextMonthFirst)) % 7);
  const from = view === "month" ? gridStart : weekStart;
  const to = view === "month" ? gridEnd : addDays(weekStart, 7);

  const [rows, options, feed, opened] = await Promise.all([
    listEvents(
      context,
      { from: sofiaToUtc(from), to: sofiaToUtc(to) },
      { mine },
    ),
    eventFormOptions(context),
    hasActiveFeed(context),
    openId ? getEvent(context, openId) : null,
  ]);
  const events = rows.map(toEventView);
  // An event opened from an email or the morning digest may sit outside the shown week.
  const extra =
    opened && !events.some((event) => event.id === opened.id)
      ? toEventView(opened)
      : null;
  const byDay = new Map<string, typeof events>();
  for (const event of events)
    byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);

  const link = (params: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = {
      view,
      date: anchor,
      mine: mine ? "1" : undefined,
      ...params,
    };
    for (const [key, value] of Object.entries(merged))
      if (value) next.set(key, value);
    return `/app/calendar?${next}`;
  };
  const step =
    view === "month"
      ? (direction: number) =>
          addDays(monthFirst, direction * 32).slice(0, 7) + "-01"
      : (direction: number) => addDays(weekStart, direction * 7);
  const title =
    view === "month"
      ? monthTitle.format(utcDate(monthFirst))
      : `${dayTitle.format(utcDate(weekStart)).replace(/^\S+\s/, "")} – ${dayTitle.format(utcDate(addDays(weekStart, 6))).replace(/^\S+\s/, "")}`;
  const days = Array.from(
    {
      length:
        view === "month"
          ? Math.round(
              (Date.parse(gridEnd) - Date.parse(gridStart)) / 86_400_000,
            )
          : 7,
    },
    (_, index) => addDays(from, index),
  );
  // On phones neighbouring days with nothing in them share one line; keyed by the first day of each run.
  const emptyRuns = emptyDayRuns(
    view === "week" ? days : [],
    (day) => byDay.has(day),
    today,
  );
  const upcomingDeadlines = events.filter(
    (event) =>
      event.kind === "deadline" &&
      event.status === "scheduled" &&
      event.date >= today,
  ).length;

  return (
    <PageShell>
      <PageHeader
        page="calendar"
        actions={
          <>
            <FeedPanel active={Boolean(feed)} />
            <NewEventButton
              options={options}
              // A new link while the calendar is already open starts a fresh form.
              key={`${newKind}-${newProjectId}`}
              initiallyOpen={newKind !== null}
              defaults={{
                date: anchor >= today ? anchor : today,
                kind: newKind ?? undefined,
                projectId: newProjectId,
              }}
            />
          </>
        }
      />
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 border-y py-3",
          !legal && "border-ink",
        )}
      >
        <div className="flex items-center gap-1">
          <Link
            href={link({ date: step(-1) })}
            aria-label="Назад"
            className="grid size-9 place-items-center border hover:bg-muted"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <Link
            href={link({ date: today })}
            className="inline-flex h-9 items-center border px-3 text-sm font-medium hover:bg-muted"
          >
            Днес
          </Link>
          <Link
            href={link({ date: step(1) })}
            aria-label="Напред"
            className="grid size-9 place-items-center border hover:bg-muted"
          >
            <ChevronRight className="size-4" />
          </Link>
          <h2
            className={cn(
              "ml-2 text-lg font-bold first-letter:uppercase",
              legal && "tracking-tight sm:text-2xl",
            )}
          >
            {title}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {upcomingDeadlines ? (
            <span
              className={cn("text-late", legal ? "mr-1" : "font-mono text-xs")}
            >
              {upcomingDeadlines} {upcomingDeadlines === 1 ? "срок" : "срока"}{" "}
              напред
            </span>
          ) : null}
          <div className="flex border">
            <Link
              href={link({ mine: undefined })}
              className={cn("px-3 py-1.5", !mine && "bg-ink text-paper")}
            >
              Всички
            </Link>
            <Link
              href={link({ mine: "1" })}
              className={cn("px-3 py-1.5", mine && "bg-ink text-paper")}
            >
              Моите
            </Link>
          </div>
          <div className="flex border">
            <Link
              href={link({ view: "week" })}
              className={cn(
                "px-3 py-1.5",
                view === "week" && "bg-ink text-paper",
              )}
            >
              Седмица
            </Link>
            <Link
              href={link({ view: "month" })}
              className={cn(
                "px-3 py-1.5",
                view === "month" && "bg-ink text-paper",
              )}
            >
              Месец
            </Link>
          </div>
        </div>
      </div>

      {legal ? (
        <LegalCalendar
          view={view}
          days={days}
          month={monthFirst.slice(0, 7)}
          today={today}
          now={sofiaParts(new Date()).time}
          events={events}
          extra={extra}
          options={options}
          openId={openId}
          hideDoneInitially={hideDone}
          mine={mine}
        />
      ) : view === "week" ? (
        <div className="grid gap-6">
          {days.map((day) => {
            const items = byDay.get(day) ?? [];
            const run = emptyRuns.get(day);
            return (
              <Fragment key={day}>
                {run ? (
                  <p
                    className={cn(
                      "-my-2 flex justify-between gap-3 text-sm text-muted-foreground sm:hidden",
                      run.at(-1)! < today && "opacity-70",
                    )}
                  >
                    <span className="first-letter:uppercase">
                      {run.length === 1
                        ? shortDay.format(utcDate(day))
                        : `${shortDay.format(utcDate(day))} – ${shortDay.format(utcDate(run.at(-1)!))}`}
                    </span>
                    <span>нищо</span>
                  </p>
                ) : null}
                <section
                  className={cn(
                    "grid gap-1",
                    day < today && "opacity-70",
                    !items.length && day !== today && "max-sm:hidden",
                  )}
                >
                  <h3
                    className={cn(
                      "flex items-baseline justify-between border-b border-ink pb-1.5 font-mono text-xs tracking-[0.06em] uppercase",
                      day === today && "text-blue",
                    )}
                  >
                    <span>
                      {day === today ? "Днес · " : ""}
                      {dayTitle.format(utcDate(day))}
                    </span>
                    <span className="text-muted-foreground">
                      {items.length || ""}
                    </span>
                  </h3>
                  {items.length ? (
                    items.map((event) => (
                      <EventItem
                        key={event.id}
                        event={event}
                        options={options}
                        initiallyOpen={event.id === openId}
                      />
                    ))
                  ) : (
                    <p className="py-2 text-sm text-muted-foreground">Нищо.</p>
                  )}
                </section>
              </Fragment>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[44rem] grid-cols-7 border-t border-l border-ink">
            {weekdays.map((name) => (
              <div
                key={name}
                className="border-r border-b border-ink px-2 py-1.5 font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase"
              >
                {name}
              </div>
            ))}
            {days.map((day) => {
              const items = byDay.get(day) ?? [];
              const outside = day.slice(0, 7) !== monthFirst.slice(0, 7);
              return (
                <div
                  key={day}
                  className={cn(
                    "min-h-28 border-r border-b border-ink p-1",
                    outside && "bg-muted/40",
                    day === today && "bg-blue-tint",
                  )}
                >
                  <Link
                    href={link({ view: "week", date: day })}
                    className={cn(
                      "mb-0.5 block px-1 font-mono text-xs",
                      outside && "text-muted-foreground",
                      day === today && "font-bold text-blue",
                    )}
                  >
                    {Number(day.slice(8))}
                  </Link>
                  {items.slice(0, 4).map((event) => (
                    <EventItem
                      key={event.id}
                      event={event}
                      options={options}
                      compact
                      initiallyOpen={event.id === openId}
                    />
                  ))}
                  {items.length > 4 ? (
                    <Link
                      href={link({ view: "week", date: day })}
                      className="block px-1 text-xs text-blue"
                    >
                      още {items.length - 4}
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {extra && !legal ? (
        <div className="sr-only">
          <EventItem event={extra} options={options} initiallyOpen />
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Напомнянията идват по имейл от info@pakto.net.{" "}
        {context.features.morningDigest
          ? "Сутрешният имейл „Днес и утре“ е пуснат за всеки работен ден в 7:30."
          : `Сутрешният имейл „Днес и утре“ се пуска от Настройки → ${context.features.vertical === "legal" ? "Кантора" : "Фирма"} → Модули.`}
      </p>
    </PageShell>
  );
}
