import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { AdminTabs } from "@/components/admin/admin-tabs";
import { AdminRequestPanel } from "@/components/feature-requests/admin-request-panel";
import { RequestStatusTag } from "@/components/feature-requests/status-tag";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { cn } from "@/lib/utils";
import {
  featureRequestModules,
  featureRequestStatuses,
  moduleLabels,
  requestCode,
  statusLabels,
  type FeatureRequestModule,
  type FeatureRequestStatus,
} from "@/modules/feature-requests/labels";
import {
  adminGetRequest,
  adminListRequests,
  adminStatusCounts,
  type AdminRequestFilters,
} from "@/modules/feature-requests/queries";
import {
  isPlatformAdmin,
  requirePlatformAdmin,
} from "@/modules/platform-admin/access";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isPlatformAdmin())
      ? "Заявки за функции"
      : "Страницата не е намерена",
  };
}

function shortDate(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}.${month}${year === String(new Date().getFullYear()) ? "" : `.${year}`}`;
}

function daysUntil(iso: string) {
  return Math.round(
    (new Date(`${iso}T12:00:00Z`).getTime() - Date.now()) / 86_400_000,
  );
}

export default async function AdminRequestsPage({
  searchParams,
}: PageProps<"/app/admin/requests">) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const text = (key: string) =>
    typeof params[key] === "string" ? (params[key] as string) : "";
  const filters: AdminRequestFilters = {
    status: (featureRequestStatuses as readonly string[]).includes(
      text("status"),
    )
      ? (text("status") as FeatureRequestStatus)
      : "all",
    module: (featureRequestModules as readonly string[]).includes(
      text("module"),
    )
      ? (text("module") as FeatureRequestModule)
      : "all",
    q: text("q").trim().slice(0, 100),
  };
  const selectedId = z.uuid().safeParse(text("id")).success ? text("id") : null;
  const [rows, stats, selected] = await Promise.all([
    adminListRequests(filters),
    adminStatusCounts(),
    selectedId ? adminGetRequest(selectedId) : null,
  ]);

  const query = (
    change: Partial<Record<"status" | "module" | "q" | "id", string | null>>,
  ) => {
    const next = new URLSearchParams();
    const merged = {
      status: filters.status === "all" ? null : filters.status,
      module: filters.module === "all" ? null : filters.module,
      q: filters.q || null,
      id: selectedId,
      ...change,
    };
    for (const [key, value] of Object.entries(merged))
      if (value) next.set(key, value);
    const string = next.toString();
    return string ? `/app/admin/requests?${string}` : "/app/admin/requests";
  };

  const kpis: { label: string; value: number; className?: string }[] = [
    {
      label: "Получени",
      value: stats.counts.received,
      className: stats.counts.received ? "bg-blue-tint" : undefined,
    },
    { label: "Разглеждаме", value: stats.counts.reviewing },
    { label: "Планирани", value: stats.counts.planned },
    { label: "В разработка", value: stats.counts.in_progress },
    { label: "Пуснати · 30 дни", value: stats.released30 },
    {
      label: "Срок до 7 дни",
      value: stats.dueSoon,
      className: stats.dueSoon ? "bg-warn-tint text-warn" : undefined,
    },
  ];

  return (
    <PageShell className="gap-5">
      <AdminTabs active="requests" newRequests={stats.counts.received} />
      <PageHeader page="adminRequests" />
      <dl className="grid grid-cols-2 border border-ink sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className={cn(
              "border-ink px-4 py-3 not-last:border-r max-sm:even:border-r-0 max-xl:[&:nth-child(-n+3)]:border-b",
              kpi.className,
            )}
          >
            <dt className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
              {kpi.label}
            </dt>
            <dd className="mt-1 text-3xl font-extrabold tracking-[-0.03em]">
              {kpi.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2">
        <nav
          aria-label="Статус"
          className="flex flex-wrap border border-ink sm:w-fit"
        >
          {(["all", ...featureRequestStatuses] as const).map((status) => (
            <Link
              key={status}
              href={query({
                status: status === "all" ? null : status,
                id: null,
              })}
              aria-current={filters.status === status ? "page" : undefined}
              scroll={false}
              className={cn(
                "border-ink px-3 py-1.5 text-sm not-last:border-r",
                filters.status === status && "bg-ink text-paper",
              )}
            >
              {status === "all" ? "Всички" : statusLabels[status]}
            </Link>
          ))}
        </nav>
        <form action="/app/admin/requests" className="flex flex-wrap gap-2">
          {filters.status !== "all" ? (
            <input type="hidden" name="status" value={filters.status} />
          ) : null}
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Търси по текст или фирма"
            className="h-9 min-w-0 flex-1 border border-ink bg-card px-3 text-sm"
          />
          <select
            name="module"
            defaultValue={filters.module}
            className="h-9 border border-ink bg-card px-2 text-sm"
          >
            <option value="all">Модул: всички</option>
            {featureRequestModules.map((module) => (
              <option key={module} value={module}>
                {moduleLabels[module]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-9 border border-ink px-3 text-sm font-medium hover:bg-ink hover:text-paper"
          >
            Търси
          </button>
        </form>
      </div>

      <div
        className={cn(
          "grid gap-6",
          selected && "xl:grid-cols-[minmax(0,1fr)_26rem]",
        )}
      >
        <div className="@container min-w-0">
          {rows.length === 0 ? (
            <p className="border border-dashed border-ink py-10 text-center text-sm text-muted-foreground">
              Няма заявки с тези филтри.
            </p>
          ) : (
            <ul className="border-t border-ink">
              {rows.map((row) => {
                const left =
                  row.dueOn &&
                  (row.status === "planned" || row.status === "in_progress")
                    ? daysUntil(row.dueOn)
                    : null;
                return (
                  <li key={row.id} className="border-b border-hairline">
                    <Link
                      href={query({ id: row.id })}
                      scroll={false}
                      className={cn(
                        "grid gap-1.5 px-3 py-3 hover:bg-muted/50 @3xl:grid-cols-[minmax(0,1fr)_9rem_8rem_3.5rem_9rem_7rem] @3xl:items-start @3xl:gap-3",
                        row.id === selectedId &&
                          "bg-blue-tint hover:bg-blue-tint",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{row.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {requestCode(row.number)} · {shortDate(row.createdAt)}
                          {row.mergedIntoId ? " · свързана" : ""}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 @3xl:contents">
                        <span className="text-sm">{row.organizationName}</span>
                        <span className="text-sm text-muted-foreground @3xl:text-foreground">
                          {moduleLabels[row.module]}
                        </span>
                        <span
                          className="font-mono text-sm max-@3xl:hidden"
                          title="Фирми, които искат това"
                        >
                          {row.mergedIntoId ? "—" : row.companies}
                        </span>
                        <span>
                          <RequestStatusTag status={row.status} />
                        </span>
                        <span
                          className={cn(
                            "font-mono text-xs",
                            left !== null && left <= 7 && "text-warn",
                            left !== null && left < 0 && "text-late",
                          )}
                        >
                          {row.status === "released"
                            ? "пусната"
                            : row.dueOn && left !== null
                              ? `${shortDate(row.dueOn)} · ${left < 0 ? `${-left} дни закъснение` : `${left} дни`}`
                              : "—"}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {selected ? (
          <AdminRequestPanel
            key={`${selected.id}-${selected.status}`}
            request={selected}
            closeHref={query({ id: null })}
          />
        ) : null}
      </div>
    </PageShell>
  );
}
