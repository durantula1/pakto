import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { FeeStatusBadge } from "@/components/cases/fee-status-badge";
import { RemindPayment } from "@/components/finance/remind-payment";
import { ExportDataLink } from "@/components/settings/account-dialogs";
import { DataTable } from "@/components/workspace/data-table";
import { FeesSwitch } from "@/components/workspace/fees-switch";
import { ListPagination } from "@/components/workspace/list-filters";
import { PageHeader } from "@/components/workspace/page/page-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { RowSummary } from "@/components/workspace/row-summary";
import { can } from "@/lib/authz/permissions";
import { getCurrentMember } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  lastPage,
  PAGE_SIZE,
  pageHref,
  pageOffset,
  parsePage,
} from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { listFees, type FeeRow } from "@/modules/cases/fee-queries";
import { feeRest, feeStatus } from "@/modules/cases/fees";
import { sumReceiptsByMonth } from "@/modules/finance/queries";
import { getOrganizationSettings } from "@/modules/organizations/queries";
import { readFeeFilters } from "./fee-filters";
import { FeeTotals, feeColumns, feesTableClassName } from "./fees-frame";
import { FeesToolbar } from "./fees-toolbar";

export const metadata: Metadata = { title: "Хонорари" };

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  // "5 950,00 €" as everywhere else; Bulgarian leaves the space out below 10 000 by default.
  useGrouping: "always",
});
const dayFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Sofia",
});
const monthName = new Intl.DateTimeFormat("bg-BG", {
  month: "long",
  timeZone: "UTC",
});
const money = (minor: number) => euro.format(minor / 100);
const isoDay = (value: string) => value.split("-").reverse().join(".");
const countFees = (count: number) =>
  `${count} ${count === 1 ? "хонорар" : "хонорара"}`;
const sum = (fees: FeeRow[], of: (fee: FeeRow) => number) =>
  fees.reduce((total, fee) => total + of(fee), 0);
/** An overpaid fee counts as paid in full, so the three sums always agree. */
const paidOf = (fee: FeeRow) => Math.min(fee.receivedMinor, fee.amountMinor);

function confirmation(fee: FeeRow) {
  if (fee.confirmedAt)
    return `потвърден от клиента ${dayFormat.format(fee.confirmedAt)}`;
  return fee.requested ? "чака потвърждение" : "не е изпратен на клиента";
}

/** A law firm's fees across all cases: what is agreed, paid, owed and late. Fees are added in the case. */
export default async function FeesPage({
  searchParams,
}: PageProps<"/app/fees">) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal" || !context.features.finance)
    notFound();
  const member = await getCurrentMember(context);
  if (!can(member, "finance.view"))
    return (
      <PageShell>
        <PageHeader page="fees" />
        <EmptyState
          illustration={false}
          title="Нямаш достъп до хонорарите на кантората."
        />
      </PageShell>
    );
  const params = await searchParams;
  const filters = await readFeeFilters(context, params);
  const { today, searchState } = filters;
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const owner = context.role === "owner";
  const [all, income, organization] = await Promise.all([
    listFees(context),
    sumReceiptsByMonth(context, { from: `${year}-01-01`, to: today }),
    owner ? getOrganizationSettings(context.organizationId) : null,
  ]);
  const portal = context.features.portalMode !== "off";
  const canRemind = can(member, "payments.record") && portal;
  const open = all.filter((fee) => feeRest(fee) > 0);
  const late = open.filter((fee) => feeStatus(fee, today) === "late");
  const received = (prefix: string) =>
    income
      .filter((row) => row.month.startsWith(prefix))
      .reduce((total, row) => total + Math.round(Number(row.total) * 100), 0);

  const fees = all.filter(filters.matches);
  const page = parsePage(params.page);
  if (page > lastPage(fees.length))
    redirect(pageHref("/app/fees", searchState, "page", lastPage(fees.length)));
  const shown = fees.slice(pageOffset(page), pageOffset(page) + PAGE_SIZE);
  const reminderDays = organization?.clientPaymentReminderDays ?? 0;
  const exportQuery = new URLSearchParams(
    Object.entries(searchState).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  ).toString();

  const remind = (fee: FeeRow) =>
    canRemind && feeRest(fee) > 0 && (fee.requested || fee.confirmedAt) ? (
      <RemindPayment
        projectId={fee.projectId}
        installmentId={fee.id}
        remindedOn={fee.remindedAt ? dayFormat.format(fee.remindedAt) : null}
      />
    ) : null;

  return (
    <PageShell className="gap-4">
      <PageHeader
        page="fees"
        actions={
          all.length ? (
            <ExportDataLink
              href={`/api/fees/export${exportQuery ? `?${exportQuery}` : ""}`}
              label="Изтегли в Excel"
              fileLabel="Хонорари · Excel"
            />
          ) : undefined
        }
      />
      <FeesSwitch current="fees" />
      <FeeTotals
        items={[
          {
            label: "Остава за плащане",
            value: money(sum(open, feeRest)),
            hint: open.length ? countFees(open.length) : null,
            href: "/app/fees?status=open",
          },
          {
            label: "Просрочени",
            value: money(sum(late, feeRest)),
            hint: late.length ? countFees(late.length) : null,
            href: "/app/fees?status=late",
            late: late.length > 0,
          },
          {
            label: `Получено през ${monthName.format(new Date(`${month}-01T00:00:00Z`))}`,
            value: money(received(month)),
            href: `/app/finance?from=${month}-01&to=${today}`,
          },
          {
            label: `Получено през ${year}`,
            value: money(received(year)),
            hint: "Виж по месеци",
            href: `/app/finance?from=${year}-01-01&to=${today}`,
          },
        ]}
      />
      {all.length ? (
        <>
          <FeesToolbar
            today={today}
            period={filters.period}
            status={filters.status}
            project={filters.project}
            client={filters.client}
          />
          {fees.length ? (
            <DataTable
              label="Хонорари"
              columns={feeColumns(canRemind)}
              density="compact"
              className={feesTableClassName}
              rows={shown.map((fee) => {
                const status = feeStatus(fee, today);
                const rest = feeRest(fee);
                const due = fee.dueOn ? isoDay(fee.dueOn) : null;
                return {
                  id: fee.id,
                  href: `/app/projects/${fee.projectId}?tab=payments`,
                  summary: (
                    <div className="grid grid-cols-1 gap-2">
                      <RowSummary
                        title={fee.clientName ?? fee.projectName}
                        aside={money(rest || fee.amountMinor)}
                        detail={[due && rest ? `до ${due}` : null, fee.title]
                          .filter(Boolean)
                          .join(" · ")}
                        state={<FeeStatusBadge status={status} />}
                      />
                      {status === "late" ? remind(fee) : null}
                    </div>
                  ),
                  cells: [
                    <div key="client" className="min-w-32 font-medium">
                      {fee.clientName ?? "—"}
                    </div>,
                    <div key="fee" className="min-w-44">
                      <p>{fee.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {fee.projectName}
                        {rest ? ` · ${confirmation(fee)}` : null}
                      </p>
                    </div>,
                    <span
                      key="due"
                      className={cn(
                        status === "late"
                          ? "font-medium text-late-ink"
                          : !due && "text-muted-foreground",
                      )}
                    >
                      {due ?? "—"}
                    </span>,
                    money(fee.amountMinor),
                    money(paidOf(fee)),
                    <span
                      key="rest"
                      className={rest ? "font-semibold" : undefined}
                    >
                      {money(rest)}
                    </span>,
                    <FeeStatusBadge key="status" status={status} />,
                    ...(canRemind ? [remind(fee)] : []),
                  ],
                };
              })}
              footer={
                <>
                  <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-ink px-3 py-2.5 text-sm tabular-nums max-sm:px-4">
                    <span className="font-semibold">
                      {countFees(fees.length)}
                    </span>
                    <span>
                      Договорено {money(sum(fees, (fee) => fee.amountMinor))}
                    </span>
                    <span>Платено {money(sum(fees, paidOf))}</span>
                    <span>Остатък {money(sum(fees, feeRest))}</span>
                  </p>
                  <ListPagination
                    path="/app/fees"
                    params={searchState}
                    page={page}
                    total={fees.length}
                    density="compact"
                  />
                </>
              }
            />
          ) : (
            <EmptyState
              title="Няма хонорари с тези филтри"
              description={
                filters.period
                  ? "Периодът гледа падежа, а ако хонорарът няма падеж, деня, в който е добавен."
                  : "Смени или изчисти филтрите."
              }
            />
          )}
          {owner && portal ? (
            <p className="text-sm text-muted-foreground">
              {reminderDays
                ? `Клиентът получава автоматично напомняне ${reminderDays} ${reminderDays === 1 ? "ден" : "дни"} след падежа. `
                : "Pakto може сам да напомня на клиента, когато хонорар се просрочи. "}
              <Link
                href="/app/settings/organization?tab=modules"
                className="font-medium text-blue underline-offset-4 hover:underline"
              >
                {reminderDays ? "Промени" : "Включи го"}
              </Link>
            </p>
          ) : null}
        </>
      ) : (
        <div className="border border-ink bg-card p-6">
          <p className="font-semibold">Още няма хонорари.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Хонорарът се добавя от делото, в таба „Хонорари“: пишеш за какво е и
            сумата.
          </p>
          <Link
            href="/app/projects"
            className="mt-4 inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Към делата
          </Link>
        </div>
      )}
    </PageShell>
  );
}
