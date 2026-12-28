import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { ListPagination } from "@/components/workspace/list-filters";
import { RowSummary } from "@/components/workspace/row-summary";
import { EmptyState } from "@/components/workspace/page/page-shell";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { lastPage, PAGE_SIZE, pageHref, pageOffset } from "@/lib/pagination";
import { countClients, listClients } from "@/modules/clients/queries";

const label = "Клиенти";

const columns: DataTableColumn[] = [
  { id: "name", header: "Клиент", skeleton: "stack" },
  { id: "projects", header: "Проекти", className: "text-right" },
  {
    id: "waiting",
    header: "Чака клиента",
    skeleton: "badge",
    className: "text-right",
  },
];

const legalColumns: DataTableColumn[] = [
  { id: "name", header: "Клиент", skeleton: "stack" },
  { id: "projects", header: "Дела", className: "text-right" },
];

export async function ClientsTable({
  context,
  filters,
  page,
  searchState,
}: {
  context: TenantContext;
  filters: { query: string; archived: boolean };
  page: number;
  searchState: Record<string, string>;
}) {
  const [clients, total] = await Promise.all([
    listClients(context, {
      ...filters,
      limit: PAGE_SIZE,
      offset: pageOffset(page),
    }),
    countClients(context, filters),
  ]);
  if (!clients.length && page > lastPage(total))
    redirect(pageHref("/app/clients", searchState, "page", lastPage(total)));
  if (!clients.length) {
    return filters.query || filters.archived ? (
      <EmptyState
        title="Няма намерени клиенти"
        description="Опитай с друго име, имейл или телефон."
      />
    ) : (
      <EmptyState
        title="Още няма клиенти"
        description={
          context.features.vertical === "legal"
            ? "Добави клиент с „Нов клиент“ или направо с ново дело."
            : "Добави клиент с „Нов клиент“ или направо с нов проект."
        }
      />
    );
  }
  const legal = context.features.vertical === "legal";
  return (
    <DataTable
      label={label}
      columns={legal ? legalColumns : columns}
      rows={clients.map((client) => ({
        id: client.id,
        href: `/app/clients/${client.id}`,
        summary: (
          <RowSummary
            title={client.name}
            detail={
              client.projects === 0
                ? legal
                  ? "Няма дела"
                  : "Няма проекти"
                : `${client.projects} ${
                    legal
                      ? client.projects === 1
                        ? "дело"
                        : "дела"
                      : client.projects === 1
                        ? "проект"
                        : "проекта"
                  }${client.phone ? ` · ${client.phone}` : ""}`
            }
            state={
              !legal && client.waiting ? (
                <Badge variant="sent">Чака клиента</Badge>
              ) : null
            }
          />
        ),
        cells: [
          <div key="name">
            <p className="font-medium">{client.name}</p>
            <p className="text-sm text-muted-foreground">
              {[client.phone, client.email].filter(Boolean).join(" · ") ||
                "Без контакти"}
            </p>
          </div>,
          client.activeProjects === client.projects
            ? client.projects
            : `${client.activeProjects} активни от ${client.projects}`,
          ...(legal
            ? []
            : [
                client.waiting ? (
                  <Badge key="waiting" variant="warning-soft">
                    {client.waiting}
                  </Badge>
                ) : (
                  <span key="waiting" className="text-muted-foreground">
                    —
                  </span>
                ),
              ]),
        ],
      }))}
      footer={
        <ListPagination
          path="/app/clients"
          params={searchState}
          page={page}
          total={total}
        />
      }
    />
  );
}

export function ClientsTableSkeleton({ legal = false }: { legal?: boolean }) {
  return (
    <DataTableSkeleton label={label} columns={legal ? legalColumns : columns} />
  );
}
