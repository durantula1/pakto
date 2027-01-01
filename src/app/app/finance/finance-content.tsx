import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Banknote,
  FolderKanban,
  CircleEllipsis,
  CreditCard,
  Landmark,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { FinanceChart } from "@/components/workspace/finance-chart";
import {
  ListPagination,
  ListPaginationSkeleton,
} from "@/components/workspace/list-filters";
import {
  EmptyResultAction,
  EmptyResultActions,
} from "@/components/workspace/page/empty-result";
import { EmptyState } from "@/components/workspace/page/page-shell";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { lastPage, PAGE_SIZE, pageHref, pageOffset } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  countReceipts,
  listReceipts,
  sofiaToday,
  sumReceiptsByMonth,
  type ReceiptFilters,
} from "@/modules/finance/queries";
import { cents, formatCents } from "@/modules/projects/state";
import {
  financeToolbarWidths,
  formatIsoDate,
  kindOptions,
  methodOptions,
} from "./finance-filters";

const label = "Получени плащания";

const columns: DataTableColumn[] = [
  { id: "date", header: "Дата", className: "w-28 tabular-nums" },
  { id: "project", header: "Проект", mobile: "primary" },
  { id: "kind", header: "Вид", skeleton: "badge" },
  { id: "method", header: "Начин на плащане" },
  { id: "amount", header: "Сума", className: "text-right" },
];

const legalColumns: DataTableColumn[] = [
  { id: "date", header: "Дата", className: "w-28 tabular-nums" },
  { id: "project", header: "Дело", mobile: "primary" },
  { id: "fee", header: "Хонорар" },
  { id: "method", header: "Начин на плащане" },
  { id: "amount", header: "Сума", className: "text-right" },
];

const methodIcons: Record<string, typeof Landmark> = {
  bank: Landmark,
  cash: Banknote,
  card: CreditCard,
};

const monthName = new Intl.DateTimeFormat("bg-BG", {
  month: "long",
  timeZone: "UTC",
});

function monthOffset(month: string, offset: number) {
  const [year, part] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, part - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
}

/** The range of the same length that ends the day before `from`. */
function previousRange(from: string, to: string) {
  const day = 86_400_000;
  const start = Date.parse(`${from}T00:00:00Z`);
  const length = Date.parse(`${to}T00:00:00Z`) - start;
  const previousTo = start - day;
  return {
    from: new Date(previousTo - length).toISOString().slice(0, 10),
    to: new Date(previousTo).toISOString().slice(0, 10),
  };
}

function sum(rows: { total: string }[]) {
  return rows.reduce((total, row) => total + cents(row.total), 0n);
}

/** One card: totals on the left, the monthly bars on the right. The skeleton fills the same slots. */
function SummaryFrame({
  total,
  delta,
  facts,
  chart,
}: {
  total: React.ReactNode;
  delta: React.ReactNode;
  facts: React.ReactNode;
  chart: React.ReactNode;
}) {
  return (
    <Card className="grid gap-4 p-4 lg:grid-cols-[minmax(15rem,auto)_1fr] lg:gap-6">
      <div className="flex flex-col justify-center gap-1">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Wallet className="size-4" />
          Получено
        </p>
        <div className="flex h-8 items-center text-2xl font-semibold tabular-nums">
          {total}
        </div>
        <div className="flex h-4 items-center text-xs">{delta}</div>
        <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
          {facts}
        </div>
      </div>
      <div className="min-w-0">{chart}</div>
    </Card>
  );
}

function Delta({ current, previous }: { current: bigint; previous: bigint }) {
  if (previous === 0n)
    return (
      <span className="text-muted-foreground">
        Няма плащания в предходния период
      </span>
    );
  const change = Number(((current - previous) * 1000n) / previous) / 10;
  const up = change >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className="flex items-center gap-1">
      <span
        className={cn(
          "flex items-center gap-0.5 font-medium",
          up ? "text-foreground" : "text-destructive",
        )}
      >
        <Icon
          className={cn("size-3.5", up && "rounded-sm bg-ok-tint text-ink")}
        />
        {up ? "+" : ""}
        {change.toLocaleString("bg-BG", { maximumFractionDigits: 1 })}%
      </span>
      <span className="text-muted-foreground">спрямо предходния период</span>
    </span>
  );
}

/**
 * A law firm's income: the total of every year and, for the year the period ends in, of each month. A tap
 * shows the payments behind the number. Follows the other filters, never the period.
 */
function IncomeByMonth({
  rows,
  year,
  today,
  searchState,
}: {
  rows: { month: string; total: string }[];
  year: string;
  today: string;
  searchState: Record<string, string>;
}) {
  const months = new Map(rows.map((row) => [row.month, cents(row.total)]));
  const years = new Map<string, bigint>([
    [today.slice(0, 4), 0n],
    [year, 0n],
  ]);
  for (const [month, total] of months)
    years.set(month.slice(0, 4), (years.get(month.slice(0, 4)) ?? 0n) + total);
  const href = (from: string, to: string) =>
    pageHref("/app/finance", { ...searchState, from, to }, "page", 1);
  const lastDay = (month: string) =>
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0))
      .toISOString()
      .slice(0, 10);
  const chosen = (from: string, to: string) =>
    searchState.from === from && searchState.to === to;
  return (
    <section className="border border-ink bg-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink px-4 py-3">
        <h2 className="text-base font-semibold">Приходи по месеци</h2>
        <nav aria-label="Година" className="flex flex-wrap gap-2">
          {[...years]
            .sort(([left], [right]) => right.localeCompare(left))
            .map(([item, total]) => (
              <Link
                key={item}
                scroll={false}
                href={href(`${item}-01-01`, `${item}-12-31`)}
                aria-current={item === year ? "true" : undefined}
                className={cn(
                  "border border-ink px-3 py-1.5 text-sm tabular-nums",
                  item === year ? "bg-ink text-paper" : "hover:bg-muted",
                )}
              >
                {item} ·{" "}
                <span className="font-semibold">
                  {formatCents(total, "EUR")}
                </span>
              </Link>
            ))}
        </nav>
      </div>
      <ul className="grid grid-cols-3 gap-px bg-hairline sm:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: 12 }, (_, index) => {
          const month = `${year}-${String(index + 1).padStart(2, "0")}`;
          const total = months.get(month) ?? 0n;
          const from = `${month}-01`;
          const to = lastDay(month);
          return (
            <li key={month} className="bg-card">
              <Link
                scroll={false}
                href={href(from, to)}
                aria-current={chosen(from, to) ? "true" : undefined}
                className={cn(
                  "block px-3 py-2.5 hover:bg-muted sm:px-4",
                  chosen(from, to) && "bg-blue-tint",
                )}
              >
                <span className="block text-xs text-muted-foreground">
                  {monthName.format(new Date(`${from}T00:00:00Z`))}
                </span>
                <span
                  className={cn(
                    "block tabular-nums",
                    total ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {total ? formatCents(total, "EUR") : "—"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** No receipts at all reads as a first step; no match for the filters offers a way back. */
function FinanceEmpty({
  filtered,
  from,
  to,
  legal,
}: {
  filtered: boolean;
  from: string;
  to: string;
  legal: boolean;
}) {
  return filtered ? (
    <EmptyState
      title="Нищо не отговаря на филтрите"
      description={`Няма плащания между ${formatIsoDate(from)} и ${formatIsoDate(to)} с избраните филтри.`}
    >
      <EmptyResultActions>
        <EmptyResultAction href="/app/finance">
          <X />
          Изчисти филтрите
        </EmptyResultAction>
      </EmptyResultActions>
    </EmptyState>
  ) : (
    <EmptyState
      title="Все още няма плащания"
      description={
        legal
          ? "Плащане се записва с бутона „Платен“ при хонорара в делото."
          : "Плащанията се записват от страницата на проекта: аванс, междинно или окончателно плащане."
      }
    >
      <EmptyResultActions>
        <EmptyResultAction href="/app/projects" primary>
          <FolderKanban />
          {legal ? "Към делата" : "Към проектите"}
        </EmptyResultAction>
      </EmptyResultActions>
    </EmptyState>
  );
}

export async function FinanceContent({
  context,
  filters,
  filtered,
  page,
  searchState,
}: {
  context: TenantContext;
  filters: ReceiptFilters & { from: string; to: string };
  /** Any filter differs from the defaults, so an empty result means "no match", not "nothing yet". */
  filtered: boolean;
  page: number;
  searchState: Record<string, string>;
}) {
  const legal = context.features.vertical === "legal";
  const [monthlyRows, previousRows, pageRows, total, everyMonth] =
    await Promise.all([
      sumReceiptsByMonth(context, filters),
      sumReceiptsByMonth(context, {
        ...filters,
        ...previousRange(filters.from, filters.to),
      }),
      listReceipts(context, {
        ...filters,
        limit: PAGE_SIZE,
        offset: pageOffset(page),
      }),
      countReceipts(context, filters),
      legal
        ? sumReceiptsByMonth(context, {
            ...filters,
            from: "1900-01-01",
            to: "9999-12-31",
          })
        : [],
    ]);
  if (!pageRows.length && page > lastPage(total))
    redirect(pageHref("/app/finance", searchState, "page", lastPage(total)));
  const monthly = new Map(
    monthlyRows.map((row) => [row.month, cents(row.total)]),
  );
  const eur = sum(monthlyRows);
  const lastMonth = filters.to.slice(0, 7);
  const chartData: { month: string; EUR: number }[] = [];
  for (
    let month = filters.from.slice(0, 7);
    month <= lastMonth;
    month = monthOffset(month, 1)
  ) {
    chartData.push({ month, EUR: Number(monthly.get(month) ?? 0n) / 100 });
  }
  return (
    <>
      <SummaryFrame
        total={formatCents(eur, "EUR")}
        delta={<Delta current={eur} previous={sum(previousRows)} />}
        facts={
          <>
            <span>
              {total} {total === 1 ? "плащане" : "плащания"} за периода
            </span>
            <span>
              {monthName.format(new Date(`${lastMonth}-01T00:00:00Z`))}:{" "}
              {formatCents(monthly.get(lastMonth) ?? 0n, "EUR")}
            </span>
          </>
        }
        chart={<FinanceChart data={chartData} compact className="h-32" />}
      />
      {legal ? (
        <IncomeByMonth
          rows={everyMonth}
          year={lastMonth.slice(0, 4)}
          today={sofiaToday()}
          searchState={searchState}
        />
      ) : null}
      {/* An empty result only replaces the table, so the page keeps the skeleton's shape. */}
      {total === 0 ? (
        <FinanceEmpty
          filtered={filtered}
          from={filters.from}
          to={filters.to}
          legal={legal}
        />
      ) : (
        <DataTable
          label={label}
          columns={legal ? legalColumns : columns}
          density="compact"
          rows={pageRows.map((receipt) => {
            const MethodIcon = methodIcons[receipt.method] ?? CircleEllipsis;
            return {
              id: receipt.id,
              href: `/app/projects/${receipt.projectId}`,
              cells: [
                formatIsoDate(receipt.receivedOn),
                <span key="project" className="font-medium">
                  {receipt.projectName}
                </span>,
                legal ? (
                  <span key="fee">
                    {receipt.correctionOfId
                      ? "Корекция"
                      : (receipt.installmentTitle ?? "Без хонорар")}
                  </span>
                ) : (
                  <Badge
                    key="kind"
                    variant={receipt.correctionOfId ? "outline" : "secondary"}
                  >
                    {receipt.correctionOfId
                      ? "Корекция"
                      : kindOptions.find((item) => item.value === receipt.kind)
                          ?.label}
                  </Badge>
                ),
                <span
                  key="method"
                  className="inline-flex items-center gap-1.5 text-muted-foreground"
                >
                  <MethodIcon className="size-3.5" />
                  {methodOptions.find((item) => item.value === receipt.method)
                    ?.label ?? receipt.method}
                </span>,
                <span key="amount" className="font-medium tabular-nums">
                  {formatCents(cents(receipt.amount), receipt.currency)}
                </span>,
              ],
            };
          })}
          footer={
            <ListPagination
              path="/app/finance"
              params={searchState}
              page={page}
              total={total}
              density="compact"
            />
          }
        />
      )}
    </>
  );
}

/** Same controls and widths as `FinanceToolbar`, drawn as placeholders. */
export function FinanceToolbarSkeleton({ legal = false }: { legal?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Skeleton className={cn("h-8 rounded-lg", financeToolbarWidths.period)} />
      <Skeleton
        className={cn("h-8 rounded-lg", financeToolbarWidths.project)}
      />
      {legal ? null : (
        <Skeleton className={cn("h-8 rounded-lg", financeToolbarWidths.kind)} />
      )}
      <Skeleton className={cn("h-8 rounded-lg", financeToolbarWidths.method)} />
    </div>
  );
}

export function FinanceContentSkeleton({ legal = false }: { legal?: boolean }) {
  return (
    <>
      <SummaryFrame
        total={<Skeleton className="h-6 w-36" />}
        delta={<Skeleton className="h-3 w-44" />}
        facts={
          <>
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-32" />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-28" />
            </div>
          </>
        }
        chart={<Skeleton className="h-32 w-full rounded-lg" />}
      />
      <DataTableSkeleton
        label={label}
        columns={legal ? legalColumns : columns}
        density="compact"
        rows={10}
        footer={<ListPaginationSkeleton density="compact" />}
      />
    </>
  );
}
