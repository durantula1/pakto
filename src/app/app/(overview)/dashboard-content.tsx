import Link from "next/link";
import type { ReactNode } from "react";

import { CostAlertsCard } from "@/components/catalog/cost-alerts-card";
import {
  TodayRow,
  TodaySection,
  TodayTime,
  TodayTotals,
  type TodayTotal,
} from "@/components/dashboard/today-list";
import { RemindPayment } from "@/components/finance/remind-payment";
import { TaskCheck } from "@/components/tasks/task-check";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { dateOnly } from "@/lib/dates";
import { currencySymbol, formatAmount } from "@/lib/money";
import { addDays, sofiaToUtc } from "@/lib/sofia-time";
import { listEvents } from "@/modules/calendar/queries";
import { eventKindLabel } from "@/modules/calendar/labels";
import { toEventView } from "@/modules/calendar/view";
import { listCostAlerts } from "@/modules/catalog/costs";
import { formatDay } from "@/modules/change-orders/labels";
import { listChangeOrders } from "@/modules/change-orders/queries";
import { getDashboardStats } from "@/modules/dashboard/queries";
import {
  listOpenChoices,
  listPendingClaims,
  listUnansweredQuestions,
} from "@/modules/dashboard/today";
import { sofiaToday, sumReceiptsByMonth } from "@/modules/finance/queries";
import { listReceivables } from "@/modules/finance/receivables";
import { formatCents } from "@/modules/projects/state";
import { isForToday, isOverdue } from "@/modules/tasks/labels";
import { listTasks } from "@/modules/tasks/queries";
import { listStages } from "@/modules/work/queries";
import { cn } from "@/lib/utils";

const listLimit = 50;
const days = (count: number) => `${count} ${count === 1 ? "ден" : "дни"}`;
const place = (projectName: string, clientName: string | null) =>
  clientName ? `${projectName} · ${clientName}` : projectName;

/**
 * "Днес" of a firm: what waits for an answer from the team, what is for today, and what waits for the
 * client, each row with the one thing to do. The totals come last.
 */
export async function DashboardContent({
  context,
}: {
  context: TenantContext;
}) {
  const today = sofiaToday();
  const { offers: offersOn, tasks: tasksOn, calendar } = context.features;
  const money = context.features.finance && can(context, "finance.view");
  // A failure in one of the extra lists must not take the whole screen down.
  const orEmpty =
    (name: string) =>
    (cause: unknown): [] => {
      console.error(`[today:${name}]`, cause);
      return [];
    };
  const [
    counts,
    changesRequested,
    waiting,
    questions,
    claims,
    receivables,
    received,
    choices,
    tasks,
    events,
    stages,
    costAlerts,
  ] = await Promise.all([
    getDashboardStats(context),
    offersOn
      ? listChangeOrders({
          context,
          status: "changes_requested",
          limit: listLimit,
        })
      : [],
    offersOn
      ? listChangeOrders({ context, status: "waiting", limit: listLimit })
      : [],
    offersOn
      ? listUnansweredQuestions(context).catch(orEmpty("questions"))
      : [],
    money ? listPendingClaims(context).catch(orEmpty("claims")) : [],
    money ? listReceivables(context).catch(orEmpty("receivables")) : [],
    money
      ? sumReceiptsByMonth(context, {
          from: `${today.slice(0, 7)}-01`,
          to: today,
        }).catch(orEmpty("receipts"))
      : [],
    listOpenChoices(context).catch(orEmpty("choices")),
    tasksOn ? listTasks(context) : [],
    calendar
      ? listEvents(
          context,
          { from: sofiaToUtc(today), to: sofiaToUtc(addDays(today, 1)) },
          { mine: true },
        )
      : [],
    listStages({ context, range: "attention", limit: listLimit }),
    listCostAlerts(context).catch(orEmpty("cost-alerts")),
  ]);

  const canRemind =
    context.features.portalMode !== "off" && can(context, "payments.record");
  const latePayments = receivables.filter(
    (row) => row.dueOn < today && !row.claimed,
  );
  const amount = (total: string | null, currency: string | null) =>
    `${formatAmount(total ?? 0)} ${currencySymbol(currency)}`;

  const forUs: ReactNode[] = [
    ...questions.map((row) => (
      <TodayRow
        key={`q${row.id}`}
        href={`/app/offers/${row.id}?tab=messages`}
        title={`Въпрос: „${row.body}“`}
        detail={place(row.projectName, row.clientName)}
        action="Отговори"
      />
    )),
    ...changesRequested.map((row) => (
      <TodayRow
        key={`c${row.id}`}
        href={`/app/offers/${row.id}`}
        title={`Иска промяна: ${row.title ?? ""}`}
        detail={place(row.projectName, row.clientName)}
        action="Виж"
      />
    )),
    ...claims.map((row) => (
      <TodayRow
        key={`p${row.id}`}
        href={`/app/projects/${row.projectId}?tab=payments`}
        title={`Клиентът е платил ${amount(row.amount, row.currency)}`}
        detail={place(row.projectName, row.clientName)}
        action="Потвърди"
      />
    )),
    ...latePayments.map((row) => (
      <TodayRow
        key={`l${row.id}`}
        href={`/app/projects/${row.projectId}?tab=payments`}
        title={`Не е платено: ${formatCents(row.remainingMinor, row.currency)}`}
        detail={`${row.projectName} · просрочено от ${days(daysBetween(row.dueOn, today))}`}
        action={
          canRemind ? (
            <RemindPayment
              projectId={row.projectId}
              installmentId={row.id}
              remindedOn={
                row.remindedAt ? dateOnly.format(row.remindedAt) : null
              }
              className="max-sm:w-auto"
            />
          ) : (
            "Виж"
          )
        }
      />
    )),
  ];

  const mine = tasks.filter(
    (task) => task.assigneeId === context.userId && isForToday(task, today),
  );
  const forToday: ReactNode[] = [
    ...events
      .filter((event) => event.status === "scheduled")
      .map(toEventView)
      .map((event) => (
        <TodayRow
          key={`e${event.id}`}
          href={`/app/calendar?date=${event.date}&event=${event.id}`}
          lead={<TodayTime>{event.time ?? "днес"}</TodayTime>}
          title={event.title}
          detail={[
            eventKindLabel(event.kind, false),
            event.projectName,
            event.location,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      )),
    ...mine.map((task) => {
      const late = isOverdue(task, today);
      return (
        <TodayRow
          key={`t${task.id}`}
          href={`/app/projects/${task.projectId}?tab=tasks`}
          lead={<TaskCheck task={task} className="-mx-3" />}
          title={task.title}
          detail={task.projectName}
          late={late}
          aside={
            task.dueOn && late
              ? `от ${formatDay(task.dueOn).slice(0, 5)}`
              : undefined
          }
        />
      );
    }),
    ...stages
      .filter((stage) => stage.days <= 0)
      .map((stage) => (
        <TodayRow
          key={`s${stage.id}`}
          href={
            stage.offerId
              ? `/app/offers/${stage.offerId}?tab=stages`
              : `/app/projects/${stage.projectId}?tab=work`
          }
          title={`Етап: ${stage.title}`}
          detail={place(stage.projectName, stage.clientName)}
          late={stage.days < 0}
          aside={stage.days < 0 ? `от ${days(-stage.days)}` : "днес"}
        />
      )),
  ];

  const forClient: ReactNode[] = [
    ...waiting.map((row) => (
      <TodayRow
        key={`w${row.id}`}
        href={`/app/offers/${row.id}`}
        title={row.title ?? "Оферта"}
        detail={`${row.projectName} · ${row.revisionStatus === "viewed" ? "видя я, още не е решил" : "още не я е отворил"}`}
        aside={money ? amount(row.total, row.currency) : undefined}
      />
    )),
    ...choices.map((row) => (
      <TodayRow
        key={`h${row.id}`}
        href={`/app/projects/${row.projectId}?tab=choices`}
        title={row.question}
        detail={`${row.projectName} · чака отговора на клиента`}
        late={Boolean(row.dueOn && row.dueOn < today)}
        aside={row.dueOn ? `до ${formatDay(row.dueOn).slice(0, 5)}` : undefined}
      />
    )),
  ];

  const nothing = !forUs.length && !forToday.length && !forClient.length;
  if (nothing && !counts.activeProjects)
    return <FirstSteps context={context} />;

  const teamLate =
    tasksOn && can(context, "tasks.view_all")
      ? tasks.filter((task) => isOverdue(task, today)).length
      : 0;
  const totals: TodayTotal[] = [
    {
      label: "Активни проекти",
      value: String(counts.activeProjects),
      href: "/app/projects",
    },
    ...(money
      ? [
          {
            label: "Получени този месец",
            value: amount(received[0]?.total ?? "0", "EUR"),
            href: "/app/finance",
          },
        ]
      : []),
    ...(teamLate
      ? [
          {
            label: "Просрочени задачи в екипа",
            value: String(teamLate),
            href: "/app/tasks",
          },
        ]
      : []),
    ...(counts.dueSoonMilestones
      ? [
          {
            label: `Етапи до ${days(counts.stageWarningDays)}`,
            value: String(counts.dueSoonMilestones),
            href: "/app/work",
          },
        ]
      : []),
  ];

  return (
    <>
      <CostAlertsCard alerts={costAlerts} />
      <div className={columnsClassName}>
        <TodaySection
          title="Чака теб"
          rows={forUs}
          empty="Никой не чака отговор от теб."
        />
        <TodaySection
          title="За днес"
          rows={forToday}
          empty="Нямаш нищо записано за днес."
          className="lg:row-span-2"
        />
        <TodaySection title="Чака клиента" rows={forClient} />
      </div>
      <TodayTotals items={totals} />
    </>
  );
}

const columnsClassName =
  "grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-x-10";

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function FirstSteps({ context }: { context: TenantContext }) {
  const createsProjects = can(context, "projects.create");
  const makesOffers = context.features.offers && can(context, "offers.edit");
  return (
    <EmptyState
      title={createsProjects ? "Започни с първия проект" : "Още няма проекти"}
      description={
        createsProjects || makesOffers
          ? "Проект и клиент, после оферта към него. Тук ще виждаш кой чака отговор от теб и какво е за днес."
          : "Когато ти възложат проект, ще го видиш тук."
      }
    >
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {createsProjects ? (
          <Link
            href="/app/projects?new=1"
            className="inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Нов проект
          </Link>
        ) : null}
        {makesOffers ? (
          <Link
            href="/app/offers/new"
            className="inline-flex h-10 items-center border px-4 text-sm font-medium"
          >
            Нова оферта
          </Link>
        ) : null}
      </div>
    </EmptyState>
  );
}

/** The same sections with grey rows; `titles` differ for a law firm. */
export function TodaySkeleton({
  titles,
  quiet = false,
}: {
  titles: string[];
  quiet?: boolean;
}) {
  return (
    <div className={columnsClassName}>
      {titles.map((title) => (
        <section key={title} className="min-w-0">
          <h2
            className={cn(
              "border-b pb-2 font-bold tracking-tight",
              quiet ? "text-base" : "border-ink text-lg",
            )}
          >
            {title}
          </h2>
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex min-h-14 flex-col justify-center gap-2 border-b py-2.5"
            >
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function DashboardContentSkeleton() {
  return <TodaySkeleton titles={["Чака теб", "За днес"]} />;
}
