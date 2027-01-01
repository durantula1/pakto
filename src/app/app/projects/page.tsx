import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListFilters } from "@/components/workspace/list-filters";
import { NewProjectSheet } from "@/components/projects/new-project-form";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { parsePage } from "@/lib/pagination";
import { ProjectsTable, ProjectsTableSkeleton } from "./projects-table";

export async function generateMetadata(): Promise<Metadata> {
  const context = await requireTenantContext();
  return { title: context.features.vertical === "legal" ? "Дела" : "Проекти" };
}

export default async function ProjectsPage({
  searchParams,
}: PageProps<"/app/projects">) {
  const [context, params] = await Promise.all([
    requireTenantContext(),
    searchParams,
  ]);
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const status =
    params.status === "all" ||
    params.status === "completed" ||
    params.status === "archived"
      ? params.status
      : "active";
  const page = parsePage(params.page);
  const clientId =
    typeof params.client === "string" && /^[0-9a-f-]{36}$/i.test(params.client)
      ? params.client
      : undefined;
  const legal = context.features.vertical === "legal";
  const sortable = legal && context.features.calendar;
  const sort = sortable && params.sort === "next" ? "next" : undefined;
  const searchState = {
    q: query,
    status,
    ...(sort ? { sort } : {}),
    ...(clientId ? { client: clientId } : {}),
  };
  return (
    <PageShell>
      <PageHeader
        page="projects"
        actions={
          can(context, "projects.create") ? (
            <>
              {legal ? (
                <Link
                  href="/app/projects/import"
                  className="inline-flex h-10 items-center border border-ink bg-card px-4 text-sm font-medium hover:bg-muted"
                >
                  Зареди много дела
                </Link>
              ) : null}
              <NewProjectSheet
                key={String(params.new)}
                defaultOpen={params.new === "1" || params.new === "outside"}
                defaultOutside={params.new === "outside"}
              />
            </>
          ) : null
        }
      />
      <ListFilters
        query={query}
        status={status}
        statusOptions={[
          { value: "active", label: "Активни" },
          { value: "completed", label: "Приключени" },
          { value: "archived", label: "Архив" },
          { value: "all", label: "Всички" },
        ]}
        sort={
          sortable
            ? {
                value: sort ?? "updated",
                options: [
                  { value: "updated", label: "Последно променени" },
                  { value: "next", label: "Най-близък срок" },
                ],
              }
            : undefined
        }
        placeholder={
          legal
            ? "Дело, номер, съд, страна, ЕИК или клиент"
            : "Проект, адрес или клиент"
        }
      />
      <Suspense
        key={JSON.stringify({ ...searchState, page })}
        fallback={<ProjectsTableSkeleton legal={legal} />}
      >
        <ProjectsTable
          context={context}
          filters={{
            query,
            status: status === "all" ? undefined : status,
            clientId,
            sort,
          }}
          page={page}
          searchState={searchState}
        />
      </Suspense>
    </PageShell>
  );
}
