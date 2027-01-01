import Link from "next/link";
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { ListPagination } from "@/components/workspace/list-filters";
import { AllStatusesHint } from "@/components/workspace/all-statuses-hint";
import { RowSummary } from "@/components/workspace/row-summary";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { FirstCase } from "@/components/cases/first-case";
import { EmptyState } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { lastPage, PAGE_SIZE, pageHref, pageOffset } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { seesClients } from "@/modules/clients/access";
import {
  nextCaseEvents,
  reservedCases,
  suspendedCases,
} from "@/modules/calendar/queries";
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
  { id: "next", header: "Следващо действие" },
];
const nextFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

const shortFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Sofia",
});

const columns: DataTableColumn[] = [
  { id: "name", header: "Проект", skeleton: "stack" },
  { id: "client", header: "Клиент" },
  { id: "status", header: "Статус", skeleton: "badge" },
  { id: "state", header: "Какво става" },
];

type Project = Awaited<ReturnType<typeof listProjects>>[number];

const dayMonthYear = (iso: string) => iso.split("-").reverse().join(".");

/** Quieter lines between the cases than in the other lists. */
const legalTableClassName = "[&_tr]:border-hairline";

function statusBadge(status: string) {
  return (
    <Badge
      key="status"
      variant={
        projectStatusBadgeVariants[
          status as keyof typeof projectStatusBadgeVariants
        ] ?? "secondary"
      }
    >
      {projectStatusLabel(status)}
    </Badge>
  );
}

/** The one thing about the project's offers worth knowing from the list; the team's own move comes first. */
function projectState(project: Project) {
  if (project.changesRequested)
    return (
      <Badge key="state" variant="warning-soft">
        Иска промяна
      </Badge>
    );
  if (project.waiting)
    return (
      <Badge key="state" variant="sent">
        Чака клиента
      </Badge>
    );
  if (project.drafts)
    return (
      <Badge key="state" variant="draft">
        Чернова
      </Badge>
    );
  return null;
}

type NextEvent = { startsAt: Date; title: string; overdue: boolean };

/** A case on a phone: its name and client, then the next hearing, deadline or meeting. */
function CaseSummary({
  project,
  next,
  reservedOn,
  suspended,
}: {
  project: Project;
  next?: NextEvent;
  reservedOn?: string;
  suspended: boolean;
}) {
  const plain = project.status === "active" && !suspended && !reservedOn;
  return (
    <RowSummary
      title={project.name}
      aside={
        next ? (
          <span className={cn(next.overdue && "text-late-ink")}>
            {shortFormat.format(next.startsAt)}
          </span>
        ) : undefined
      }
      detail={
        next ? (
          <span className={cn(next.overdue && "text-late-ink")}>
            {next.overdue ? `Просрочен: ${next.title}` : next.title}
          </span>
        ) : reservedOn && project.status === "active" ? (
          `обявено на ${dayMonthYear(reservedOn)}`
        ) : (
          (project.clientName ?? project.contactName ?? "Без клиент")
        )
      }
      state={
        plain ? (
          next ? null : (
            "нищо насрочено"
          )
        ) : (
          <CaseStatusBadge
            status={project.status}
            suspended={suspended}
            reserved={Boolean(reservedOn)}
          />
        )
      }
    />
  );
}

/** What the case waits for: the next event (a missed deadline in red), or since when the court decides. */
function nextCell(
  project: Project,
  event: NextEvent | undefined,
  reservedOn: string | undefined,
) {
  if (event)
    return (
      <div key="next" className={cn(event.overdue && "text-late-ink")}>
        <p
          className={cn(
            "font-mono text-sm tabular-nums",
            event.overdue && "font-semibold",
          )}
        >
          {nextFormat.format(event.startsAt)}
          {event.overdue ? " · просрочен" : ""}
        </p>
        <p className={cn("text-sm", !event.overdue && "text-muted-foreground")}>
          {event.title}
        </p>
      </div>
    );
  return (
    <span key="next" className="text-sm text-muted-foreground">
      {reservedOn && project.status === "active"
        ? `обявено на ${dayMonthYear(reservedOn)}`
        : "—"}
    </span>
  );
}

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
    sort?: "next";
  };
  page: number;
  searchState: Record<string, string>;
}) {
  // The list starts with the active ones; the rest are counted, so nobody thinks they are gone.
  const [projects, total, everything] = await Promise.all([
    listProjects(context, {
      ...filters,
      limit: PAGE_SIZE,
      offset: pageOffset(page),
    }),
    countProjects(context, filters),
    filters.status === "active"
      ? countProjects(context, { ...filters, status: undefined })
      : 0,
  ]);
  const hidden = everything - total;
  if (!projects.length && page > lastPage(total))
    redirect(pageHref("/app/projects", searchState, "page", lastPage(total)));
  const linkClients = seesClients(context);
  const legal = context.features.vertical === "legal";
  const filtered = Boolean(
    filters.query ||
    filters.clientId ||
    hidden > 0 ||
    (filters.status && filters.status !== "active"),
  );
  const hint = (
    <AllStatusesHint
      count={hidden}
      href={pageHref(
        "/app/projects",
        { ...searchState, status: "all" },
        "page",
        1,
      )}
    >
      приключените
    </AllStatusesHint>
  );
  if (!projects.length) {
    if (legal && !filtered && can(context, "projects.create"))
      return <FirstCase />;
    if (legal)
      return (
        <EmptyState
          title={filtered ? "Няма такива дела" : "Добави първото дело"}
          description={
            filtered
              ? "Пробвай с друго търсене или статус."
              : "Клиент, вид на делото, съд и номер. Заседанията и сроковете добавяш после в самото дело."
          }
        >
          {hint}
        </EmptyState>
      );
    return (
      <EmptyState
        title={filtered ? "Няма такива проекти" : "Добави първия проект"}
        description={
          filtered
            ? "Пробвай с друго търсене или статус."
            : "Преди да изпратиш оферта, ти трябват проект и одобряващ."
        }
      >
        {hint}
      </EmptyState>
    );
  }
  const next =
    legal && context.features.calendar
      ? await nextCaseEvents(
          context,
          projects.map((project) => project.id),
        )
      : new Map<string, NextEvent>();
  const reserved = legal
    ? await reservedCases(
        context.organizationId,
        projects.map((project) => project.id),
      )
    : new Map<string, string>();
  const suspended = legal
    ? await suspendedCases(
        context.organizationId,
        projects.map((project) => project.id),
      )
    : new Set<string>();
  return (
    <>
      <DataTable
        label={legal ? "Дела" : label}
        columns={legal ? legalColumns : columns}
        className={legal ? legalTableClassName : undefined}
        rows={projects.map((project) => ({
          id: project.id,
          href: `/app/projects/${project.id}`,
          summary: legal ? (
            <CaseSummary
              project={project}
              next={next.get(project.id)}
              reservedOn={reserved.get(project.id)}
              suspended={suspended.has(project.id)}
            />
          ) : (
            <RowSummary
              title={project.name}
              detail={project.clientName ?? project.contactName ?? "Без клиент"}
              state={
                project.status === "active"
                  ? projectState(project)
                  : statusBadge(project.status)
              }
            />
          ),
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
            legal ? (
              <CaseStatusBadge
                key="status"
                status={project.status}
                suspended={suspended.has(project.id)}
                reserved={reserved.has(project.id)}
              />
            ) : (
              statusBadge(project.status)
            ),
            legal
              ? nextCell(
                  project,
                  next.get(project.id),
                  reserved.get(project.id),
                )
              : (projectState(project) ?? (
                  <span key="state" className="text-muted-foreground">
                    —
                  </span>
                )),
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
      {hint}
    </>
  );
}

export function ProjectsTableSkeleton({ legal = false }: { legal?: boolean }) {
  return (
    <DataTableSkeleton
      label={legal ? "Дела" : label}
      columns={legal ? legalColumns : columns}
      className={legal ? legalTableClassName : undefined}
    />
  );
}
