import Link from "next/link";
import type { ReactNode } from "react";

import { EventCheck } from "@/components/calendar/event-check";
import { DeadlineDraftCard } from "@/components/cases/deadline-draft-card";
import { NewActs } from "@/components/cases/new-acts";
import { RemindClient } from "@/components/dashboard/remind-client";
import {
  TodayRow,
  TodaySection,
  TodayTime,
  TodayTotals,
  type TodayTotal,
} from "@/components/dashboard/today-list";
import { EmptyState } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { formatAmount } from "@/lib/money";
import { cn } from "@/lib/utils";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { addDays, sofiaParts, sofiaToUtc } from "@/lib/sofia-time";
import { listFees } from "@/modules/cases/fee-queries";
import { listEvents } from "@/modules/calendar/queries";
import {
  checkableKinds,
  eventKindLabel,
  eventKindSoftTone,
} from "@/modules/calendar/labels";
import { toEventView } from "@/modules/calendar/view";
import { getDashboardStats } from "@/modules/dashboard/queries";
import {
  getCaseAttention,
  type AttentionItem,
} from "@/modules/cases/attention";
import { TodaySkeleton } from "./dashboard-content";

const weekDay = new Intl.DateTimeFormat("bg-BG", {
  weekday: "short",
  timeZone: "UTC",
});
const bgDate = (date: string) => date.split("-").reverse().join(".");
const dayMonth = (date: string) =>
  date.split("-").reverse().slice(0, 2).join(".");

/** A court has a month for its decision (чл. 235, ал. 5 ГПК); after three the wait is unusual. */
const waitTone = (days: number) =>
  days > 90
    ? "bg-late-tint text-late-ink"
    : days > 30
      ? "bg-warn-tint text-warn-ink"
      : "bg-muted text-ink";

const tagClassName =
  "inline-flex h-5 shrink-0 items-center px-1.5 text-xs font-medium";

/**
 * "Днес" of a law firm: first the deadlines and tasks that passed unmarked, then what needs a look,
 * today's hearings and deadlines, the next seven days (the same list as the 7:30 morning email) and what
 * is expected from the client. No offers, stages or change requests here.
 */
export async function LegalDashboard({ context }: { context: TenantContext }) {
  const today = sofiaTodayIso();
  const tomorrow = addDays(today, 1);
  const calendar = context.features.calendar;
  // Fees are shown only to members who may see them (an assistant has neither right).
  const showFees = context.features.finance && can(context, "finance.view");
  const [counts, upcoming, past, fees, attention] = await Promise.all([
    getDashboardStats(context),
    calendar
      ? listEvents(context, {
          from: sofiaToUtc(today),
          to: sofiaToUtc(addDays(today, 8)),
        })
      : Promise.resolve([]),
    calendar
      ? listEvents(
          context,
          // Every deadline or task that passed without being marked, however old: none may slip off this screen.
          { from: sofiaToUtc("2000-01-01"), to: sofiaToUtc(today) },
          { kind: checkableKinds, status: "scheduled" },
        )
      : Promise.resolve([]),
    showFees ? listFees(context) : Promise.resolve([]),
    getCaseAttention(context, today),
  ]);
  const events = upcoming
    .filter((event) => event.status === "scheduled")
    .map(toEventView);
  const overdue = past.map(toEventView);
  const unpaid = fees.reduce(
    (sum, fee) => sum + Math.max(fee.amountMinor - fee.receivedMinor, 0),
    0,
  );
  const unconfirmed = fees.filter((fee) => fee.requested && !fee.confirmedAt);

  if (!counts.activeProjects && !events.length && !overdue.length) {
    return (
      <div className="grid gap-6">
        {calendar ? <DeadlineDraftCard /> : null}
        <EmptyState
          title="Още няма дела"
          description="Започни с първото дело: клиент, съд и номер. После добави заседанията и сроковете, а Pakto ще напомня за тях по имейл."
        >
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {can(context, "projects.create") ? (
              <Link
                href="/app/projects?new=1"
                className="inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                Ново дело
              </Link>
            ) : null}
            {can(context, "projects.create") ? (
              <Link
                href="/app/projects/import"
                className="inline-flex h-10 items-center border border-ink px-4 text-sm font-medium"
              >
                Зареди много дела
              </Link>
            ) : null}
            {calendar ? (
              <Link
                href="/app/calendar"
                className="inline-flex h-10 items-center border border-ink px-4 text-sm font-medium"
              >
                Към календара
              </Link>
            ) : null}
          </div>
        </EmptyState>
      </div>
    );
  }

  type Event = (typeof events)[number];
  const eventHref = (event: Event) =>
    `/app/calendar?date=${event.date}&event=${event.id}`;
  const eventRow = (event: Event, lead: ReactNode) => (
    <TodayRow
      key={event.id}
      href={eventHref(event)}
      lead={lead}
      title={event.title}
      tag={
        <>
          <span className={cn(tagClassName, eventKindSoftTone[event.kind])}>
            {eventKindLabel(event.kind, true)}
          </span>
          {event.personal ? (
            <span className={cn(tagClassName, "border")}>Лично</span>
          ) : null}
        </>
      }
      detail={[event.projectName, event.proceedingLabel ?? event.location]
        .filter(Boolean)
        .join(" · ")}
      action={
        checkableKinds.includes(event.kind) ? (
          <EventCheck id={event.id} title={event.title} />
        ) : undefined
      }
    />
  );
  const attentionRow = (note: string, action?: string) =>
    function Row(item: AttentionItem) {
      return (
        <TodayRow
          key={item.id}
          href={item.href}
          title={item.title}
          detail={[note, item.detail].filter(Boolean).join(" · ")}
          action={action}
        />
      );
    };

  const missed: ReactNode[] = overdue.map((event) =>
    eventRow(
      event,
      <TodayTime late>
        {dayMonth(event.date)}
        {event.date.slice(0, 4) !== today.slice(0, 4) ? (
          <span className="block text-xs font-normal">
            {event.date.slice(0, 4)}
          </span>
        ) : null}
      </TodayTime>,
    ),
  );
  const forUs: ReactNode[] = [
    ...attention.failedReminders.map(
      attentionRow("Напомнянето не тръгна", "Виж"),
    ),
    ...attention.toReview.map(attentionRow("Документ от клиента", "Прегледай")),
    ...attention.epepProblems.map(
      attentionRow("Проблем с четенето от ЕПЕП", "Виж"),
    ),
  ];
  const forToday: ReactNode[] = events
    .filter((event) => event.date === today)
    .map((event) =>
      eventRow(event, <TodayTime>{event.time ?? "днес"}</TodayTime>),
    );
  const nextDays: ReactNode[] = events
    .filter((event) => event.date > today)
    .map((event) =>
      eventRow(
        event,
        <TodayTime>
          {event.date === tomorrow ? (
            "утре"
          ) : (
            <>
              {weekDay.format(new Date(`${event.date}T12:00:00Z`))}
              <span className="block text-xs">{dayMonth(event.date)}</span>
            </>
          )}
          {event.time ? (
            <span className="block text-xs text-muted-foreground">
              {event.time}
            </span>
          ) : null}
        </TodayTime>,
      ),
    );
  const portal = context.features.portalMode !== "off";
  /** The button, or that today's letter already went out. */
  const remind = (
    projectId: string,
    what: "documents" | "fees",
    last: Date | null,
  ) =>
    !portal ||
    !can(context, what === "fees" ? "payments.record" : "documents.send") ||
    (last && sofiaParts(last).date === today) ? undefined : (
      <RemindClient projectId={projectId} what={what} />
    );
  const checkedOn = (at: Date) => {
    const { date, time } = sofiaParts(at);
    return date === today ? `днес в ${time}` : bgDate(date);
  };
  const lastLetter = (word: string, last: Date | null) => {
    if (!last) return undefined;
    const { date } = sofiaParts(last);
    return `${word} ${date === today ? "днес" : bgDate(date)}`;
  };
  const forClient: ReactNode[] = [
    ...attention.waitingClient.map((item) => (
      <TodayRow
        key={item.id}
        href={item.href}
        title={item.title}
        detail={`Документ · ${item.detail}`}
        note={
          item.dueOn || item.remindedAt ? (
            <>
              {item.dueOn ? (
                <span className={item.late ? "text-late-ink" : undefined}>
                  До {bgDate(item.dueOn)}
                </span>
              ) : null}
              {item.dueOn && item.remindedAt ? " · " : null}
              {lastLetter("Напомнено", item.remindedAt)}
            </>
          ) : undefined
        }
        action={remind(item.projectId, "documents", item.remindedAt)}
      />
    )),
    ...unconfirmed.map((fee) => (
      <TodayRow
        key={fee.id}
        href={`/app/projects/${fee.projectId}?tab=payments`}
        title={`Да потвърди хонорар: ${fee.title}`}
        detail={`${formatAmount(fee.amountMinor / 100)} € · ${fee.projectName}`}
        note={lastLetter("Последно писмо", fee.requestedAt)}
        action={remind(fee.projectId, "fees", fee.requestedAt)}
      />
    )),
  ];
  const totals: TodayTotal[] = [
    {
      label: "Активни дела",
      value: String(counts.activeProjects),
      href: "/app/projects",
    },
    ...(showFees
      ? [
          {
            label: "Неплатени хонорари",
            value: `${formatAmount(unpaid / 100)} €`,
            href: "/app/fees",
          },
        ]
      : []),
  ];

  return (
    <>
      <TodaySection
        quiet
        title="Просрочени срокове и задачи"
        tone="late"
        rows={missed}
      />
      {calendar ? <DeadlineDraftCard /> : null}
      <NewActs acts={attention.newActs} today={today} />
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-x-10">
        <div className="contents lg:flex lg:flex-col lg:gap-8">
          {calendar ? (
            <TodaySection
              quiet
              title="За днес"
              rows={forToday}
              empty="Няма заседания, срокове и срещи за днес."
              className="max-lg:order-3"
            />
          ) : null}
          {calendar ? (
            <TodaySection
              quiet
              title="Следващите 7 дни"
              rows={nextDays}
              empty="Няма заседания и срокове в следващите 7 дни."
              className="max-lg:order-4"
            />
          ) : null}
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-8">
          <TodaySection
            quiet
            title="Чака теб"
            rows={forUs}
            className="max-lg:order-2"
          />
          <TodaySection
            quiet
            title="Очаква се от клиент"
            rows={forClient}
            empty="Нищо не чакаш от клиент."
            className="max-lg:order-5"
          />
          <TodaySection
            quiet
            title="Чакат решение"
            rows={attention.awaitingDecision.map((item) => (
              <TodayRow
                key={item.id}
                href={item.href}
                title={item.title}
                detail={item.detail}
                note={
                  item.checkedAt
                    ? `Последна проверка в ЕПЕП: ${checkedOn(item.checkedAt)}`
                    : "Не се проверява в ЕПЕП"
                }
                aside={
                  <span className={cn(tagClassName, waitTone(item.days))}>
                    {item.days === 0
                      ? "от днес"
                      : item.days === 1
                        ? "1 ден"
                        : `${item.days} дни`}
                  </span>
                }
              />
            ))}
            hint="Оранжево: над 1 месец. Червено: над 3 месеца."
            className="max-lg:order-6"
          />
          <TodaySection
            quiet
            title="Очакват образуване в съда"
            rows={attention.filings.map(attentionRow(""))}
            className="max-lg:order-7"
          />
        </div>
      </div>
      <TodayTotals quiet items={totals} />
    </>
  );
}

export function LegalDashboardSkeleton() {
  return <TodaySkeleton quiet titles={["За днес", "Очаква се от клиент"]} />;
}
