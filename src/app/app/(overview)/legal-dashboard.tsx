import Link from "next/link";
import { CalendarClock, Euro, FolderOpen, Gavel } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { StatCard, StatCardSkeleton } from "@/components/workspace/stat-card";
import { EmptyState } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { addDays, sofiaToUtc } from "@/lib/sofia-time";
import { cn } from "@/lib/utils";
import { listFees } from "@/modules/cases/fee-queries";
import { listEvents } from "@/modules/calendar/queries";
import { eventKindLabel, eventKindTone } from "@/modules/calendar/labels";
import { toEventView } from "@/modules/calendar/view";
import { getDashboardStats } from "@/modules/dashboard/queries";
import {
  getCaseAttention,
  type AttentionItem,
} from "@/modules/cases/attention";

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const dayHeading = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const linkClass =
  "shrink-0 text-sm font-medium text-blue underline-offset-4 hover:underline";

/**
 * A law firm's first screen: what is in court and what is due, today and in the next seven days,
 * the same list as the 7:30 morning email. No offers, stages or change requests here.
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
  const needsLook =
    attention.epepProblems.length +
    attention.toReview.length +
    attention.failedReminders.length;
  const events = upcoming
    .filter((event) => event.status === "scheduled")
    .map(toEventView);
  const overdue = past
    .filter((event) => event.status === "scheduled")
    .map(toEventView);
  const todayCount = events.filter((event) => event.date === today).length;
  const deadlines = events.filter((event) => event.kind === "deadline").length;
  const unpaid = fees.reduce(
    (sum, fee) => sum + Math.max(fee.amountMinor - fee.receivedMinor, 0),
    0,
  );
  const waiting = fees.filter(
    (fee) => fee.requested && !fee.confirmedAt,
  ).length;
  const hearings = events.filter((event) => event.kind === "hearing").length;

  const byDay = new Map<string, typeof events>();
  for (const event of events)
    byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  const dayName = (date: string) =>
    date === today
      ? "Днес"
      : date === tomorrow
        ? "Утре"
        : dayHeading.format(new Date(`${date}T12:00:00Z`));
  const eventHref = (event: { id: string; date: string }) =>
    `/app/calendar?date=${event.date}&event=${event.id}`;

  if (!counts.activeProjects && !events.length && !overdue.length) {
    return (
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
    );
  }

  const attentionBlocks: {
    title: string;
    tone?: "late" | "warn";
    items: (AttentionItem & { late?: boolean })[];
  }[] = [
    {
      title: "Изтекли срокове, които не са отметнати",
      tone: "late" as const,
      items: overdue.map((event) => ({
        id: event.id,
        title: event.title,
        detail: [
          `${event.date.split("-").reverse().join(".")}`,
          event.projectName,
        ]
          .filter(Boolean)
          .join(" · "),
        href: eventHref(event),
        late: true,
      })),
    },
    {
      title: "Напомняния, които не успяхме да изпратим",
      tone: "late" as const,
      items: attention.failedReminders,
    },
    {
      title: "Проблем с четенето от ЕПЕП",
      tone: "warn" as const,
      items: attention.epepProblems,
    },
    {
      title: "Документи от клиента за преглед",
      items: attention.toReview,
    },
    {
      title: "Чакаме документи от клиента",
      items: attention.waitingClient,
    },
    {
      title: "Очакват образуване в съда",
      items: attention.filings,
    },
  ].filter((block) => block.items.length);

  return (
    <>
      {attentionBlocks.length ? (
        <section className="flex flex-col gap-3" aria-label="Изисква внимание">
          {/* The page title already says "Какво изисква внимание". */}
          <h2 className="sr-only">
            {overdue.length || needsLook ? "Изисква внимание" : "Чака друг"}
          </h2>
          <div className="border border-ink bg-card">
            {attentionBlocks.map((block) => (
              <DayBlock
                key={block.title}
                title={`${block.title} (${block.items.length})`}
                tone={block.tone}
              >
                {block.items.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 hover:bg-muted"
                    >
                      <span
                        className={cn(
                          "font-medium",
                          item.late ? "text-late" : null,
                        )}
                      >
                        {item.title}
                      </span>
                      {item.detail ? (
                        <span className="min-w-0 text-sm text-muted-foreground">
                          {item.detail}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
                {block.items.length > 5 ? (
                  <li className="px-4 pb-2.5 text-sm text-muted-foreground">
                    и още {block.items.length - 5}
                  </li>
                ) : null}
              </DayBlock>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {calendar ? (
          <StatCard
            size="xl"
            label="Днес"
            value={todayCount}
            icon={<Gavel className="size-5" />}
            href={`/app/calendar?date=${today}`}
            hint={todayCount ? "заседания, срокове и срещи" : "нищо насрочено"}
          />
        ) : null}
        {calendar ? (
          <StatCard
            size="xl"
            label="Срокове до 7 дни"
            value={deadlines}
            icon={<CalendarClock className="size-5" />}
            href="/app/calendar"
            tone={overdue.length ? "coral" : "default"}
            hint={
              overdue.length
                ? `${overdue.length} ${overdue.length === 1 ? "изтекъл срок не е отметнат" : "изтекли срока не са отметнати"}`
                : null
            }
          />
        ) : null}
        <StatCard
          size="xl"
          label="Активни дела"
          value={counts.activeProjects}
          icon={<FolderOpen className="size-5" />}
          href="/app/projects?status=active"
          hint={null}
        />
        {showFees ? (
          <StatCard
            size="xl"
            label="Неплатени хонорари"
            value={euro.format(unpaid / 100)}
            icon={<Euro className="size-5" />}
            href="/app/fees"
            hint={waiting ? `${waiting} чакат потвърждение от клиента` : null}
          />
        ) : calendar ? (
          <StatCard
            size="xl"
            label="Заседания до 7 дни"
            value={hearings}
            icon={<Gavel className="size-5" />}
            href="/app/calendar"
            hint={null}
          />
        ) : null}
      </div>

      {calendar ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <h2 className="min-w-0 text-base font-semibold">
              Следващите 7 дни
            </h2>
            <Link href="/app/calendar" className={linkClass}>
              Календар →
            </Link>
          </div>
          {events.length ? (
            <div className="border border-ink bg-card">
              {[...byDay].map(([date, items]) => (
                <DayBlock key={date} title={dayName(date)}>
                  {items.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      href={eventHref(event)}
                      when={event.time ?? "цял ден"}
                    />
                  ))}
                </DayBlock>
              ))}
            </div>
          ) : (
            <p className="border bg-card px-4 py-5 text-sm text-muted-foreground">
              Няма заседания и срокове в следващите 7 дни.{" "}
              <Link
                href="/app/calendar"
                className="font-medium text-blue underline-offset-4 hover:underline"
              >
                Добави в календара
              </Link>
            </p>
          )}
        </section>
      ) : null}
    </>
  );
}

function DayBlock({
  title,
  tone,
  children,
}: {
  title: string;
  tone?: "late" | "warn";
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-ink last:border-b-0">
      <p
        className={cn(
          "px-4 pt-3 pb-1 font-mono text-2xs tracking-[0.06em] uppercase first-letter:uppercase",
          tone === "late"
            ? "text-late"
            : tone === "warn"
              ? "text-warn"
              : "text-muted-foreground",
        )}
      >
        {title}
      </p>
      <ul>{children}</ul>
    </div>
  );
}

function EventRow({
  event,
  href,
  when,
}: {
  event: ReturnType<typeof toEventView>;
  href: string;
  when: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-muted"
      >
        <span className="shrink-0 font-mono text-sm tabular-nums sm:w-24">
          {when}
        </span>
        <span
          className={cn(
            "shrink-0 border px-1.5 py-0.5 font-mono text-2xs tracking-[0.04em] uppercase",
            eventKindTone[event.kind],
          )}
        >
          {eventKindLabel(event.kind, true)}
        </span>
        <span className="min-w-0 flex-1 max-sm:order-1 max-sm:basis-full">
          <span className="font-medium">{event.title}</span>
          {event.projectName ? (
            <span className="text-muted-foreground">
              {" "}
              · {event.projectName}
            </span>
          ) : null}
        </span>
        {event.proceedingLabel ? (
          <span className="text-xs text-muted-foreground max-sm:order-2">
            {event.proceedingLabel}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export function LegalDashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {["Днес", "Срокове до 7 дни", "Активни дела", "Неплатени хонорари"].map(
          (label) => (
            <StatCardSkeleton
              key={label}
              size="xl"
              label={label}
              hint="blank"
            />
          ),
        )}
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Следващите 7 дни</h2>
        <Skeleton className="h-64 w-full" />
      </section>
    </>
  );
}
