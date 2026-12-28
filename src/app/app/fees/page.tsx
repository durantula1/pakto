import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { RemindPayment } from "@/components/finance/remind-payment";
import { FeesSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { getCurrentMember } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { listFees } from "@/modules/cases/fee-queries";

export const metadata: Metadata = { title: "Хонорари" };

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  // "5 950,00 €" as everywhere else; Bulgarian leaves the space out below 10 000 by default.
  useGrouping: "always",
});
const day = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Sofia",
});
const money = (minor: number) => euro.format(minor / 100);

/** A law firm's fees across all cases: what is agreed, paid and still owed. Fees are added in the case. */
export default async function FeesPage() {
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
  const fees = await listFees(context);
  const canRemind =
    can(member, "payments.record") && context.features.portalMode !== "off";
  const total = fees.reduce((sum, fee) => sum + fee.amountMinor, 0);
  const paid = fees.reduce(
    (sum, fee) => sum + Math.min(fee.receivedMinor, fee.amountMinor),
    0,
  );
  const waiting = fees.filter(
    (fee) => fee.requested && !fee.confirmedAt,
  ).length;

  return (
    <PageShell className="gap-5">
      <PageHeader page="fees" />
      <FeesSwitch current="fees" />
      <div className="grid grid-cols-2 border border-ink bg-card sm:grid-cols-4">
        {[
          ["Хонорари", money(total)],
          ["Платено", money(paid)],
          ["Остава", money(Math.max(total - paid, 0))],
          ["Чакат клиента", String(waiting)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="border-ink p-4 odd:border-r nth-[-n+2]:border-b sm:border-r sm:last:border-r-0 sm:nth-[-n+2]:border-b-0"
          >
            <p className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
              {label}
            </p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
              {value}
            </p>
          </div>
        ))}
      </div>
      {fees.length ? (
        <ul className="border-t border-ink">
          {fees.map((fee) => {
            const done = fee.receivedMinor >= fee.amountMinor;
            return (
              <li
                key={fee.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b hover:bg-muted"
              >
                <Link
                  href={`/app/projects/${fee.projectId}?tab=payments`}
                  className="flex min-w-60 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-1 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{fee.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {fee.projectName} ·{" "}
                      {fee.confirmedAt ? (
                        <span className="text-ok">
                          потвърден от клиента {day.format(fee.confirmedAt)}
                        </span>
                      ) : fee.requested ? (
                        "чака потвърждение"
                      ) : (
                        "не е изпратен на клиента"
                      )}
                    </p>
                  </div>
                  <span className="flex shrink-0 flex-col items-end sm:flex-row sm:items-center sm:gap-4">
                    <span className="font-semibold tabular-nums">
                      {money(fee.amountMinor)}
                    </span>
                    <span
                      className={
                        done
                          ? "text-right text-sm sm:w-24 font-medium text-ok"
                          : "text-right text-sm sm:w-24 text-muted-foreground"
                      }
                    >
                      {done
                        ? "Платен"
                        : fee.receivedMinor
                          ? `платени ${money(fee.receivedMinor)}`
                          : "Неплатен"}
                    </span>
                  </span>
                </Link>
                {!done && canRemind && (fee.requested || fee.confirmedAt) ? (
                  <RemindPayment
                    projectId={fee.projectId}
                    installmentId={fee.id}
                    remindedOn={
                      fee.remindedAt ? day.format(fee.remindedAt) : null
                    }
                    label="Напомни за плащане"
                    className="py-2 max-sm:pt-0"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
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
