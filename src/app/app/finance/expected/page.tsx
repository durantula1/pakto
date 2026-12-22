import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { RemindPayment } from "@/components/finance/remind-payment";
import { PaymentsSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { StatCard } from "@/components/workspace/stat-card";
import { can } from "@/lib/authz/permissions";
import { getCurrentMember } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { dateOnly } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { sofiaToday } from "@/modules/finance/queries";
import {
  listReceivables,
  listUnplanned,
  type Receivable,
} from "@/modules/finance/receivables";
import { getOrganizationSettings } from "@/modules/organizations/queries";
import { formatCents } from "@/modules/projects/state";
import { formatIsoDate } from "../finance-filters";

export const metadata: Metadata = { title: "Кой ти дължи" };

const SOON_DAYS = 30;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const dayWord = (days: number) => (days === 1 ? "ден" : "дни");

/** Totals are in euro, the currency of new projects; a sum in another currency shows only in its own row. */
const euros = (rows: { currency: string; remainingMinor: bigint }[]) =>
  formatCents(
    rows
      .filter((row) => row.currency === "EUR")
      .reduce((sum, row) => sum + row.remainingMinor, 0n),
    "EUR",
  );

/** Unpaid installments of every project, the most overdue first, with a reminder one tap away. */
export default async function ExpectedPaymentsPage() {
  const context = await requireTenantContext();
  if (!context.features.finance) notFound();
  // A law firm sees what is owed in "Хонорари".
  if (context.features.vertical === "legal") redirect("/app/fees");
  const member = await getCurrentMember(context);
  if (!can(member, "finance.view"))
    return (
      <PageShell>
        <PageHeader page="finance" />
        <EmptyState
          illustration={false}
          title="Нямаш достъп до плащанията на фирмата."
        />
      </PageShell>
    );
  const [rows, organization] = await Promise.all([
    listReceivables(context),
    getOrganizationSettings(context.organizationId),
  ]);
  const unplanned = await listUnplanned(context, rows);
  const today = sofiaToday();
  const late = rows.filter((row) => row.dueOn < today);
  const soon = rows.filter(
    (row) => row.dueOn >= today && daysBetween(today, row.dueOn) <= SOON_DAYS,
  );
  const later = rows.filter((row) => daysBetween(today, row.dueOn) > SOON_DAYS);
  const portal = context.features.portalMode !== "off";
  const canRemind = portal && can(member, "payments.record");
  const reminderDays = organization?.clientPaymentReminderDays ?? 0;

  return (
    <PageShell className="gap-5">
      <PageHeader page="finance" />
      <PaymentsSwitch current="expected" />
      {rows.length || unplanned.length ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label="Просрочени"
              value={euros(late)}
              tone={late.length ? "coral" : "default"}
              hint={count(late.length)}
            />
            <StatCard
              label={`До ${SOON_DAYS} дни`}
              value={euros(soon)}
              hint={count(soon.length)}
            />
            <StatCard
              label="Общо ти дължат"
              value={euros([...rows, ...unplanned])}
              hint={
                unplanned.length
                  ? `${euros(unplanned)} са без вноска и срок`
                  : null
              }
            />
          </div>
          {portal && context.role === "owner" ? (
            <p className="text-sm text-muted-foreground">
              {reminderDays
                ? `Клиентът получава напомняне сам, ${reminderDays} ${dayWord(reminderDays)} след срока. `
                : "Pakto може сам да напомня на клиента, когато вноска се просрочи. "}
              <Link
                href="/app/settings/organization?tab=deadlines"
                className="font-medium text-blue underline-offset-4 hover:underline"
              >
                {reminderDays ? "Промени" : "Включи го"}
              </Link>
            </p>
          ) : null}
          {(
            [
              ["Просрочени", late],
              [`Следващите ${SOON_DAYS} дни`, soon],
              ["По-нататък", later],
            ] as const
          ).map(([title, group]) =>
            group.length ? (
              <section key={title}>
                <h2 className="border-b border-ink pb-2 text-base font-semibold">
                  {title}
                </h2>
                <ul>
                  {group.map((row) => (
                    <Row
                      key={row.id}
                      row={row}
                      today={today}
                      canRemind={canRemind}
                    />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {unplanned.length ? (
            <section>
              <h2 className="text-base font-semibold">Без вноска и срок</h2>
              <p className="border-b border-ink pt-1 pb-2 text-sm text-muted-foreground">
                Договорени суми, за които няма вноска. Добави я в проекта, за да
                се вижда кога се чака плащането.
              </p>
              <ul>
                {unplanned.map((row) => (
                  <li key={row.projectId} className="border-b">
                    <Link
                      href={`/app/projects/${row.projectId}?tab=payments`}
                      className="flex items-center gap-4 px-1 py-3 hover:bg-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">
                          {row.projectName}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {row.clientName}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCents(row.remainingMinor, row.currency)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <EmptyState
          title="Никой не ти дължи"
          description="Тук се появяват вноските по одобрените оферти и по плана на проекта, докато не ги отбележиш като платени."
        />
      )}
    </PageShell>
  );
}

function count(total: number) {
  return `${total} ${total === 1 ? "вноска" : "вноски"}`;
}

function Row({
  row,
  today,
  canRemind,
}: {
  row: Receivable;
  today: string;
  canRemind: boolean;
}) {
  const late = daysBetween(row.dueOn, today);
  return (
    <li className="flex flex-wrap items-center gap-x-4 border-b hover:bg-muted">
      <Link
        href={`/app/projects/${row.projectId}?tab=payments`}
        className="flex min-w-60 flex-1 items-center gap-4 px-1 py-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {row.clientName ?? row.projectName}
          </span>
          <span className="block text-xs text-muted-foreground">
            {row.clientName ? `${row.projectName} · ` : ""}
            {row.title}
          </span>
          {row.claimed ? (
            <span className="block text-xs font-medium text-blue">
              Клиентът отбеляза, че е платил. Провери и потвърди.
            </span>
          ) : null}
        </span>
        <span className="text-right">
          <span className="block font-semibold tabular-nums">
            {formatCents(row.remainingMinor, row.currency)}
          </span>
          <span
            className={cn(
              "block text-xs tabular-nums",
              late > 0 ? "font-medium text-late" : "text-muted-foreground",
            )}
          >
            {late > 0
              ? `преди ${late} ${dayWord(late)}`
              : late === 0
                ? "днес"
                : `до ${formatIsoDate(row.dueOn)}`}
          </span>
        </span>
      </Link>
      {canRemind && !row.claimed ? (
        <RemindPayment
          projectId={row.projectId}
          installmentId={row.id}
          remindedOn={row.remindedAt ? dateOnly.format(row.remindedAt) : null}
          className="py-2 max-sm:px-1 max-sm:pt-0"
        />
      ) : null}
    </li>
  );
}
