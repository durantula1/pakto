import type { Metadata } from "next";
import Link from "next/link";

import { NewRequestDialog } from "@/components/feature-requests/new-request-dialog";
import { RequestPromise } from "@/components/feature-requests/request-promise";
import { RequestStatusTag } from "@/components/feature-requests/status-tag";
import { PageHeader } from "@/components/workspace/page/page-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { cn } from "@/lib/utils";
import {
  activeStatuses,
  moduleLabels,
  requestCode,
} from "@/modules/feature-requests/labels";
import {
  listOrganizationRequests,
  type FeatureRequestRow,
} from "@/modules/feature-requests/queries";

export const metadata: Metadata = { title: "Заявки за функции" };

const views = {
  active: {
    label: "Активни",
    match: (row: FeatureRequestRow) => activeStatuses.includes(row.status),
  },
  released: {
    label: "Пуснати",
    match: (row: FeatureRequestRow) => row.status === "released",
  },
  declined: {
    label: "Отказани",
    match: (row: FeatureRequestRow) => row.status === "declined",
  },
  all: { label: "Всички", match: () => true },
} as const;
type View = keyof typeof views;

function shortDate(iso: string | null) {
  if (!iso) return null;
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}

export default async function RequestsPage({
  searchParams,
}: PageProps<"/app/requests">) {
  const context = await requireTenantContext();
  const params = await searchParams;
  const view: View =
    typeof params.view === "string" && params.view in views
      ? (params.view as View)
      : "active";
  const rows = await listOrganizationRequests(context);
  const shown = rows.filter(views[view].match);

  return (
    <PageShell className="gap-6">
      <PageHeader page="requests" actions={<NewRequestDialog />} />
      <RequestPromise />
      {rows.length === 0 ? (
        <EmptyState
          title="Още няма заявки"
          description="Липсва ти нещо в Pakto? Опиши го и ще ти отговорим до 3 работни дни."
        >
          <div className="mt-4 flex justify-center">
            <NewRequestDialog />
          </div>
        </EmptyState>
      ) : (
        <div>
          <nav
            aria-label="Изглед"
            className="flex overflow-x-auto border-b border-ink"
          >
            {(Object.keys(views) as View[]).map((key) => (
              <Link
                key={key}
                href={
                  key === "active"
                    ? "/app/requests"
                    : `/app/requests?view=${key}`
                }
                aria-current={view === key ? "page" : undefined}
                scroll={false}
                className={cn(
                  "-mb-px border border-transparent border-b-0 px-3.5 py-2.5 text-sm whitespace-nowrap",
                  view === key && "border-ink bg-background font-semibold",
                )}
              >
                {views[key].label}{" "}
                <span className="ml-1 font-mono text-2xs text-muted-foreground">
                  {rows.filter(views[key].match).length}
                </span>
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Няма заявки в този изглед.
            </p>
          ) : (
            <ul>
              {shown.map((row) => (
                <li key={row.id} className="border-b border-hairline">
                  <Link
                    href={`/app/requests/${row.id}`}
                    className="grid gap-2 py-3.5 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_9rem_7rem] sm:items-center sm:gap-4 sm:px-3"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold">
                        {row.news ? (
                          <span
                            className="size-2 shrink-0 bg-blue"
                            aria-label="Ново"
                          />
                        ) : null}
                        <span className="truncate">{row.title}</span>
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {requestCode(row.number)} ·{" "}
                        {row.news && row.replied
                          ? "Нов отговор от Pakto"
                          : `Заявена на ${shortDate(row.createdAt)}`}
                      </span>
                    </span>
                    <span className="text-sm max-sm:hidden">
                      {moduleLabels[row.module]}
                    </span>
                    <span className="truncate text-sm max-sm:hidden">
                      {row.authorName}
                    </span>
                    <span className="flex items-center justify-between gap-3 sm:block">
                      <RequestStatusTag status={row.status} />
                      <span className="font-mono text-xs sm:hidden">
                        {row.dueOn && activeStatuses.includes(row.status)
                          ? `до ${shortDate(row.dueOn)}`
                          : ""}
                      </span>
                    </span>
                    <span className="font-mono text-sm max-sm:hidden">
                      {row.dueOn && activeStatuses.includes(row.status)
                        ? shortDate(row.dueOn)
                        : "—"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Срокът тече от деня, в който заявката стане „Планирана“. Ако не
            можем да я направим, ти пишем защо.
          </p>
        </div>
      )}
    </PageShell>
  );
}
