import Link from "next/link";
import type { ReactNode } from "react";

import { DeadlineDraftCard } from "@/components/cases/deadline-draft-card";
import { NewActs } from "@/components/cases/new-acts";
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
import { sofiaTodayIso } from "@/lib/sofia-today";
import { addDays, sofiaToUtc } from "@/lib/sofia-time";
import { listFees } from "@/modules/cases/fee-queries";
import { listEvents } from "@/modules/calendar/queries";
import { eventKindLabel } from "@/modules/calendar/labels";
import { toEventView } from "@/modules/calendar/view";
import { getDashboardStats } from "@/modules/dashboard/queries";
import {
  getCaseAttention,
  type AttentionItem,
} from "@/modules/cases/attention";
import { TodaySkeleton } from "./dashboard-content";

const shortDay = new Intl.DateTimeFormat("bg-BG", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

/**
 * "Днес" of a law firm: deadlines that passed unmarked, what needs a look, today's hearings and
 * deadlines, the next seven days (the same list as the 7:30 morning email) and what the client owes.
 * No offers, stages or change requests here.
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
          // Every deadline that passed without being marked, however old: none may slip off this screen.
          { from: sofiaToUtc("2000-01-01"), to: sofiaToUtc(today) },
          { kind: "deadline" },
        )
      : Promise.resolve([]),
    showFees ? listFees(context) : Promise.resolve([]),
    getCaseAttention(context, today),
  ]);
  const events = upcoming
    .filter((event) => event.status === "scheduled")
    .map(toEventView);
  const overdue = past
    .filter((event) => event.status === "scheduled")
    .map(toEventView);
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
  const eventDetail = (event: Event) =>
    [
      eventKindLabel(event.kind, true),
      event.projectName,
      event.proceedingLabel ?? event.location,
    ]
      .filter(Boolean)
      .join(" · ");
  const attentionRow = (note: string, action?: string, late = false) =>
    function Row(item: AttentionItem) {
      return (
        <TodayRow
          key={item.id}
          href={item.href}
          title={item.title}
          detail={[note, item.detail].filter(Boolean).join(" · ")}
          action={action}
          late={late}
        />
      );
    };

  const missed: ReactNode[] = overdue.map((event) => (
    <TodayRow
      key={event.id}
      href={eventHref(event)}
      title={event.title}
      detail={event.projectName}
      late
      aside={event.date.split("-").reverse().join(".")}
      action="Отметни"
    />
  ));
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
    .map((event) => (
      <TodayRow
        key={event.id}
        href={eventHref(event)}
        lead={<TodayTime>{event.time ?? "днес"}</TodayTime>}
        title={event.title}
        detail={eventDetail(event)}
      />
    ));
  const nextDays: ReactNode[] = events
    .filter((event) => event.date > today)
    .map((event) => (
      <TodayRow
        key={event.id}
        href={eventHref(event)}
        title={event.title}
        detail={eventDetail(event)}
        aside={
          <>
            {event.date === tomorrow
              ? "утре"
              : shortDay.format(new Date(`${event.date}T12:00:00Z`))}
            {event.time ? <span className="block">{event.time}</span> : null}
          </>
        }
      />
    ));
  const forClient: ReactNode[] = [
    ...attention.waitingClient.map(attentionRow("Документ")),
    ...unconfirmed.map((fee) => (
      <TodayRow
        key={fee.id}
        href={`/app/projects/${fee.projectId}?tab=payments`}
        title={`Да потвърди хонорар: ${fee.title}`}
        detail={fee.projectName}
        aside={`${formatAmount(fee.amountMinor / 100)} €`}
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
      {calendar ? <DeadlineDraftCard /> : null}
      <NewActs acts={attention.newActs} today={today} />
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-x-10">
        <div className="contents lg:flex lg:flex-col lg:gap-8">
          <TodaySection
            title="Изтекли срокове"
            tone="late"
            rows={missed}
            className="max-lg:order-1"
          />
          {calendar ? (
            <TodaySection
              title="За днес"
              rows={forToday}
              empty="Няма заседания, срокове и срещи за днес."
              className="max-lg:order-3"
            />
          ) : null}
          {calendar ? (
            <TodaySection
              title="Следващите 7 дни"
              rows={nextDays}
              empty="Няма заседания и срокове в следващите 7 дни."
              className="max-lg:order-4"
            />
          ) : null}
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-8">
          <TodaySection
            title="Чака теб"
            rows={forUs}
            className="max-lg:order-2"
          />
          <TodaySection
            title="Чака клиента"
            rows={forClient}
            empty="Нищо не чакаш от клиент."
            className="max-lg:order-5"
          />
          <TodaySection
            title="Чакат решение"
            rows={attention.awaitingDecision.map((item) => (
              <TodayRow
                key={item.id}
                href={item.href}
                title={item.title}
                detail={item.detail}
                aside={
                  item.days === 0
                    ? "от днес"
                    : item.days === 1
                      ? "1 ден"
                      : `${item.days} дни`
                }
              />
            ))}
            className="max-lg:order-6"
          />
          <TodaySection
            title="Очакват образуване в съда"
            rows={attention.filings.map(attentionRow(""))}
            className="max-lg:order-7"
          />
        </div>
      </div>
      <TodayTotals items={totals} />
    </>
  );
}

export function LegalDashboardSkeleton() {
  return <TodaySkeleton titles={["За днес", "Чака клиента"]} />;
}
