import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Building2, Mail, Phone, User } from "lucide-react";
import { registryStatusLabels } from "@/modules/registry/labels";
import { companyStates } from "@/modules/registry/watch";

import { NewProjectSheet } from "@/components/projects/new-project-form";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbCurrent } from "@/components/workspace/app-breadcrumb";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { DetailHeader } from "@/components/workspace/detail-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { managesClients, seesClients } from "@/modules/clients/access";
import { ClientStatusBadge } from "@/components/clients/client-status-badge";
import { clientKind, clientKindLabels } from "@/modules/clients/kind";
import { ClientActions } from "@/components/clients/client-actions";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { reservedCases, suspendedCases } from "@/modules/calendar/queries";
import { getClient, getClientHistory } from "@/modules/clients/queries";
import { timelineLabel } from "@/components/change-orders/document-timeline";
import { listFees } from "@/modules/cases/fee-queries";
import {
  formatCents,
  getProjectsTotals,
  type ProjectTotals,
} from "@/modules/projects/state";
import { projectStatusBadgeVariants } from "@/app/app/projects/[projectId]/project-skeleton";
import { dateWithTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Клиент" };

const baseColumns: DataTableColumn[] = [
  { id: "name", header: "Проект", skeleton: "stack" },
  { id: "status", header: "Статус", skeleton: "badge" },
  { id: "documents", header: "Оферти и промени", className: "text-right" },
  {
    id: "waiting",
    header: "Чака клиента",
    skeleton: "badge",
    className: "text-right",
  },
];
const moneyColumn: DataTableColumn = {
  id: "remaining",
  header: "Остава",
  className: "text-right",
};
const legalColumns: DataTableColumn[] = [
  { id: "name", header: "Дело", skeleton: "stack" },
  { id: "status", header: "Статус", skeleton: "badge" },
];
const feeColumns: DataTableColumn[] = [
  { id: "fee", header: "Хонорар", className: "text-right" },
  { id: "remaining", header: "Остава", className: "text-right" },
];
const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  // "5 950,00 €" as everywhere else; Bulgarian leaves the space out below 10 000 by default.
  useGrouping: "always",
});

const dateTime = dateWithTime;

type Totals = { contract: bigint; paid: bigint; remaining: bigint };

function projectsSummary(total: number, active: number, legal: boolean) {
  if (legal) {
    if (!total) return "Още няма дела";
    const noun = total === 1 ? "дело" : "дела";
    if (active === total)
      return `${total} ${noun}${total === 1 ? ", активно" : ", всички активни"}`;
    return `${total} ${noun} · ${active} ${active === 1 ? "активно" : "активни"}`;
  }
  if (!total) return "Още няма проекти";
  const noun = total === 1 ? "проект" : "проекта";
  if (active === total)
    return `${total} ${noun}${total === 1 ? ", активен" : ", всички активни"}`;
  return `${total} ${noun} · ${active} ${active === 1 ? "активен" : "активни"}`;
}

export default async function ClientPage({
  params,
}: PageProps<"/app/clients/[clientId]">) {
  const [{ clientId }, context] = await Promise.all([
    params,
    requireTenantContext(),
  ]);
  if (!seesClients(context) || !/^[0-9a-f-]{36}$/i.test(clientId)) notFound();
  // Only the projects the caller may see; none of them means no card, unless the caller sees every project.
  const client = await getClient(context, clientId);
  if (!client) notFound();
  const active = client.projects.filter(
    (project) => project.status === "active" && !project.archivedAt,
  ).length;
  const waiting = client.projects.reduce(
    (sum, project) => sum + project.waiting,
    0,
  );
  // Money only for those who already see payments; per currency, never summed across currencies.
  const seesMoney =
    can(context, "finance.view") || can(context, "payments.record");
  const legal = context.features.vertical === "legal";
  const company =
    legal && client.eik
      ? ((await companyStates([client.eik])).get(client.eik) ?? null)
      : null;
  // A law firm's money is its case fees, not offer contracts.
  const clientProjects = new Set(client.projects.map((project) => project.id));
  const fees =
    legal && seesMoney && context.features.finance
      ? (await listFees(context)).filter((fee) =>
          clientProjects.has(fee.projectId),
        )
      : [];
  const feesByProject = new Map<string, { total: number; paid: number }>();
  for (const fee of fees) {
    const row = feesByProject.get(fee.projectId) ?? { total: 0, paid: 0 };
    row.total += fee.amountMinor;
    row.paid += Math.min(fee.receivedMinor, fee.amountMinor);
    feesByProject.set(fee.projectId, row);
  }
  const feeTotal = fees.reduce((sum, fee) => sum + fee.amountMinor, 0);
  const feePaid = fees.reduce(
    (sum, fee) => sum + Math.min(fee.receivedMinor, fee.amountMinor),
    0,
  );
  const caseIds = legal ? client.projects.map((project) => project.id) : [];
  const [reserved, suspended] = await Promise.all([
    reservedCases(context.organizationId, caseIds),
    suspendedCases(context.organizationId, caseIds),
  ]);
  const history = await getClientHistory(
    context,
    client.id,
    client.projects.map((project) => project.id),
  );
  const projectName = new Map(
    client.projects.map((project) => [project.id, project.name]),
  );
  const remainingByProject =
    seesMoney && !legal
      ? await getProjectsTotals(
          context.organizationId,
          client.projects.map((project) => project.id),
        )
      : new Map<string, ProjectTotals>();
  const totals = new Map<string, Totals>();
  for (const state of remainingByProject.values()) {
    if (!state.contractMinor && !state.paidMinor) continue;
    const row = totals.get(state.currency) ?? {
      contract: 0n,
      paid: 0n,
      remaining: 0n,
    };
    row.contract += state.contractMinor;
    row.paid += state.paidMinor;
    row.remaining += state.remainingMinor;
    totals.set(state.currency, row);
  }
  const columns = legal
    ? fees.length
      ? [...legalColumns, ...feeColumns]
      : legalColumns
    : seesMoney
      ? [...baseColumns, moneyColumn]
      : baseColumns;

  return (
    <PageShell>
      <BreadcrumbCurrent label={client.name} />
      <DetailHeader
        inBreadcrumb
        backHref="/app/clients"
        backLabel="Клиенти"
        title={client.name}
        status={
          legal ? (
            <ClientStatusBadge archived={Boolean(client.archivedAt)} />
          ) : client.archivedAt ? (
            <Badge variant="secondary">В архива</Badge>
          ) : null
        }
        metadata={
          <>
            {legal ? (
              <span className="inline-flex items-center gap-1.5">
                {clientKind(client) === "company" ? (
                  <Building2 className="size-3.5" />
                ) : (
                  <User className="size-3.5" />
                )}
                {clientKindLabels[clientKind(client)]}
              </span>
            ) : null}
            {legal && client.eik ? (
              <span className="inline-flex items-center gap-1.5">
                ЕИК {client.eik}
                {company && company.status !== "active" ? (
                  <span className="border border-late px-1.5 font-mono text-3xs text-late uppercase">
                    {registryStatusLabels[company.status]}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    (следим я в Търговския регистър)
                  </span>
                )}
              </span>
            ) : null}
            {client.phone ? (
              <a
                href={`tel:${client.phone}`}
                className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
              >
                <Phone className="size-3.5" /> {client.phone}
              </a>
            ) : null}
            {client.email ? (
              <a
                href={`mailto:${client.email}`}
                className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
              >
                <Mail className="size-3.5" /> {client.email}
                {client.emailVerified ? (
                  <span className="text-xs text-muted-foreground">
                    (потвърден)
                  </span>
                ) : null}
              </a>
            ) : null}
            <span>
              {projectsSummary(client.projects.length, active, legal)}
            </span>
          </>
        }
        action={
          <ClientActions
            client={client}
            canEdit={managesClients(context)}
            canArchive={context.role === "owner"}
            emailLocked={client.emailVerified}
            hasActiveProject={active > 0}
          />
        }
      />
      {client.notes ? (
        <p className="rounded-xl border bg-card p-4 text-sm whitespace-pre-line">
          {client.notes}
        </p>
      ) : null}
      {legal && fees.length ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["Хонорар", feeTotal],
              ["Платено", feePaid],
              ["Остава", Math.max(feeTotal - feePaid, 0)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {euro.format(value / 100)}
              </p>
            </div>
          ))}
        </div>
      ) : null}
      {totals.size ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["Договорено", "contract"],
              ["Платено", "paid"],
              ["Остава", "remaining"],
            ] as const
          ).map(([label, key]) => (
            <div key={key} className="rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              {[...totals].map(([currency, row]) => (
                <p
                  key={currency}
                  className="mt-1 text-xl font-semibold tabular-nums"
                >
                  {formatCents(row[key], currency)}
                </p>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {waiting && !legal ? (
        <p
          role="status"
          className="rounded-xl bg-warn-tint px-4 py-3 text-sm text-warn"
        >
          {waiting === 1
            ? "1 оферта или промяна чака решение от клиента."
            : `${waiting} оферти и промени чакат решение от клиента.`}
        </p>
      ) : null}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {legal ? "Дела" : "Проекти"}
          </h2>
          {can(context, "projects.create") && !client.archivedAt ? (
            <NewProjectSheet
              defaultClient={{
                id: client.id,
                name: client.name,
                email: client.email,
                phone: client.phone,
                projects: client.projects.length,
              }}
            />
          ) : null}
        </div>
        {!client.projects.length ? (
          <EmptyState
            illustration={false}
            title={legal ? "Още няма дела" : "Още няма проекти"}
            description={
              legal
                ? "Добави първото дело с „Ново дело“. Клиентът вече е избран."
                : "Добави първия проект с „Нов проект“. Клиентът вече е избран."
            }
          />
        ) : (
          <DataTable
            label={legal ? "Дела на клиента" : "Проекти на клиента"}
            columns={columns}
            rows={client.projects.map((project) => ({
              id: project.id,
              href: `/app/projects/${project.id}`,
              cells: [
                <div key="name">
                  <p className="font-medium">{project.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {project.siteAddress}
                  </p>
                </div>,
                legal ? (
                  <CaseStatusBadge
                    key="status"
                    status={project.archivedAt ? "archived" : project.status}
                    suspended={suspended.has(project.id)}
                    reserved={reserved.has(project.id)}
                  />
                ) : (
                  <Badge
                    key="status"
                    variant={
                      project.archivedAt
                        ? projectStatusBadgeVariants.archived
                        : project.status === "active"
                          ? projectStatusBadgeVariants.active
                          : projectStatusBadgeVariants.completed
                    }
                  >
                    {project.archivedAt
                      ? "В архива"
                      : project.status === "active"
                        ? "Активен"
                        : "Приключен"}
                  </Badge>
                ),
                ...(legal
                  ? fees.length
                    ? (() => {
                        const row = feesByProject.get(project.id);
                        return row
                          ? [
                              <span key="fee" className="tabular-nums">
                                {euro.format(row.total / 100)}
                              </span>,
                              <span key="remaining" className="tabular-nums">
                                {euro.format(
                                  Math.max(row.total - row.paid, 0) / 100,
                                )}
                              </span>,
                            ]
                          : [
                              <span key="fee" className="text-muted-foreground">
                                —
                              </span>,
                              <span
                                key="remaining"
                                className="text-muted-foreground"
                              >
                                —
                              </span>,
                            ];
                      })()
                    : []
                  : [
                      project.documents || (
                        <span key="documents" className="text-muted-foreground">
                          —
                        </span>
                      ),
                      project.waiting ? (
                        <Badge key="waiting" variant="warning-soft">
                          {project.waiting}
                        </Badge>
                      ) : (
                        <span key="waiting" className="text-muted-foreground">
                          —
                        </span>
                      ),
                      ...(seesMoney
                        ? [remainingCell(remainingByProject.get(project.id))]
                        : []),
                    ]),
              ],
            }))}
          />
        )}
      </section>
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">История</h2>
          <p className="text-sm text-muted-foreground">
            {history.lastSeenAt
              ? `Последно в портала: ${dateTime.format(history.lastSeenAt)}`
              : "Още не е отварял портала"}
          </p>
        </div>
        {history.events.length ? (
          <ol className="divide-y rounded-xl border bg-card">
            {history.events.map((event) => (
              <li
                key={event.id}
                className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm"
              >
                <span className="min-w-0 break-words">
                  <span className="font-medium">
                    {timelineLabel(event.eventType, legal)}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    · {projectName.get(event.projectId) ?? ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {dateTime.format(event.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
            Още няма събития.
          </p>
        )}
      </section>
    </PageShell>
  );
}

function remainingCell(
  state:
    | { contractMinor: bigint; remainingMinor: bigint; currency: string }
    | undefined,
) {
  if (!state || !state.contractMinor)
    return (
      <span key="remaining" className="text-muted-foreground">
        —
      </span>
    );
  return (
    <span key="remaining" className="tabular-nums">
      {formatCents(state.remainingMinor, state.currency)}
    </span>
  );
}
