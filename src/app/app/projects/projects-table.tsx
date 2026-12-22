import Link from "next/link";
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import {
  ListPagination,
  ListPaginationSkeleton,
} from "@/components/workspace/list-filters";
import { EmptyState } from "@/components/workspace/page/page-shell";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { lastPage, PAGE_SIZE, pageHref, pageOffset } from "@/lib/pagination";
import { seesClients } from "@/modules/clients/access";
import { nextCaseEvents } from "@/modules/calendar/queries";
import { countProjects, listProjects } from "@/modules/projects/queries";
import {
  projectStatusBadgeVariants,
  projectStatusLabel,
} from "./[projectId]/project-skeleton";

const label = "Проекти";

const legalColumns: DataTableColumn[] = [
  { id: "name", header: "Дело", skeleton: "stack" },
  { id: "client", header: "Клиент" },
  { id: "status", header: "Статус", skeleton: "badge" },
  { id: "next", header: "Следващо" },
];
const nextFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

const columns: DataTableColumn[] = [
  { id: "name", header: "Проект", skeleton: "stack" },
  { id: "client", header: "Клиент" },
  { id: "status", header: "Статус", skeleton: "badge" },
  { id: "open", header: "Отворени", className: "text-right" },
];

export async function ProjectsTable({
  context,
  filters,
  page,
  searchState,
}: {
  context: TenantContext;
  filters: {
    query: string;
    status?: "active" | "completed" | "archived";
    clientId?: string;
  };
  page: number;
  searchState: Record<string, string>;
}) {
  const [projects, total] = await Promise.all([
    listProjects(context, {
      ...filters,
      limit: PAGE_SIZE,
      offset: pageOffset(page),
    }),
    countProjects(context, filters),
  ]);
  if (!projects.length && page > lastPage(total))
    redirect(pageHref("/app/projects", searchState, "page", lastPage(total)));
  const linkClients = seesClients(context);
  const legal = context.features.vertical === "legal";
  const filtered = Boolean(filters.query || filters.status || filters.clientId);
  if (!projects.length) {
    if (legal)
      return (
        <EmptyState
          title={
            filtered
              ? "Няма такива дела"
              : "Добави първото дело"
          }
          description={
            filtered
              ? "Пробвай с друго търсене или статус."
              : "Клиент, вид на делото, съд и номер. Заседанията и сроковете добавяш после в самото дело."
          }
        />
      );
    return (
      <EmptyState
        title={filtered ? "Няма такива проекти" : "Добави първия проект"}
        description={
          filtered
            ? "Пробвай с друго търсене или статус."
            : "Преди да изпратиш оферта, ти трябват проект и одобряващ."
        }
      />
    );
  }
  const next =
    legal && context.features.calendar
      ? await nextCaseEvents(
          context,
          projects.map((project) => project.id),
        )
      : new Map<string, { startsAt: Date; title: string }>();
  return (
    <DataTable
      label={legal ? "Дела" : label}
      columns={legal ? legalColumns : columns}
      rows={projects.map((project) => ({
        id: project.id,
        href: `/app/projects/${project.id}`,
        cells: [
          <div key="name">
            <p className="font-medium">{project.name}</p>
            <p className="text-sm text-muted-foreground">
              {project.siteAddress}
            </p>
          </div>,
          project.clientId && project.clientName ? (
            linkClients ? (
              <Link
                key="client"
                href={`/app/clients/${project.clientId}`}
                className="font-medium hover:underline"
              >
                {project.clientName}
              </Link>
            ) : (
              project.clientName
            )
          ) : (
            (project.contactName ?? "Без клиент")
          ),
          <Badge
            key="status"
            variant={
              projectStatusBadgeVariants[
                project.status as keyof typeof projectStatusBadgeVariants
              ] ?? "secondary"
            }
          >
            {projectStatusLabel(project.status, legal)}
          </Badge>,
          legal
            ? (() => {
                const event = next.get(project.id);
                return event ? (
                  <div key="next">
                    <p className="font-mono text-sm tabular-nums">
                      {nextFormat.format(event.startsAt)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {event.title}
                    </p>
                  </div>
                ) : (
                  <span key="next" className="text-muted-foreground">
                    —
                  </span>
                );
              })()
            : project.openChanges,
        ],
      }))}
      footer={
        <ListPagination
          path="/app/projects"
          params={searchState}
          page={page}
          total={total}
        />
      }
    />
  );
}

export function ProjectsTableSkeleton({ legal = false }: { legal?: boolean }) {
  return (
    <DataTableSkeleton
      label={legal ? "Дела" : label}
      columns={legal ? legalColumns : columns}
      footer={<ListPaginationSkeleton />}
    />
  );
}
