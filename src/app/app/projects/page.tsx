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
    params.status === "active" ||
    params.status === "completed" ||
    params.status === "archived"
      ? params.status
      : "all";
  const page = parsePage(params.page);
  const clientId =
    typeof params.client === "string" && /^[0-9a-f-]{36}$/i.test(params.client)
      ? params.client
      : undefined;
  const searchState = {
    q: query,
    status,
    ...(clientId ? { client: clientId } : {}),
  };
  return (
    <PageShell>
      <PageHeader
        page="projects"
        actions={
          can(context, "projects.create") ? (
            <div className="flex flex-wrap gap-2">
              {context.features.vertical === "legal" ? (
                <>
                  <Link
                    href="/app/projects/import"
                    className="inline-flex min-h-10 items-center border border-ink px-4 text-sm font-medium hover:bg-muted"
                  >
                    Внеси от Excel
                  </Link>
                  <NewProjectSheet label="Импорт от ЕПЕП" variant="outline" />
                </>
              ) : null}
              <NewProjectSheet defaultOpen={params.new === "1"} />
            </div>
          ) : null
        }
      />
      <ListFilters
        query={query}
        status={status}
        statusOptions={[
          { value: "all", label: "Всички" },
          { value: "active", label: "Активни" },
          { value: "completed", label: "Приключени" },
          { value: "archived", label: "Архив" },
        ]}
        placeholder={
          context.features.vertical === "legal"
            ? "Дело, номер, съд, страна, ЕИК или клиент"
            : "Проект, адрес или клиент"
        }
      />
      <Suspense
        key={JSON.stringify({ ...searchState, page })}
        fallback={
          <ProjectsTableSkeleton
            legal={context.features.vertical === "legal"}
          />
        }
      >
        <ProjectsTable
          context={context}
          filters={{
            query,
            status: status === "all" ? undefined : status,
            clientId,
          }}
          page={page}
          searchState={searchState}
        />
      </Suspense>
    </PageShell>
  );
}
