import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ExportDataLink } from "@/components/settings/account-dialogs";
import { PageHeader } from "@/components/workspace/page/page-header";
import { FeesSwitch, PaymentsSwitch } from "@/components/workspace/fees-switch";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { getCurrentMember } from "@/lib/authz/project-access";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { parsePage } from "@/lib/pagination";
import { FinanceContent, FinanceContentSkeleton } from "./finance-content";
import { readReceiptFilters } from "./finance-params";
import { FinanceToolbar } from "./finance-toolbar";

export const metadata: Metadata = { title: "Плащания" };

export default async function FinancePage({
  searchParams,
}: PageProps<"/app/finance">) {
  const context = await requireTenantContext();
  if (!context.features.finance) notFound();
  const member = await getCurrentMember(context);
  if (!can(member, "finance.view"))
    return (
      <PageShell>
        <PageHeader page="finance" />
        <EmptyState
          illustration={false}
          title="Нямаш достъп до месечната справка."
        />
      </PageShell>
    );
  const params = await searchParams;
  const { defaults, filters, project, client, kind, method } =
    await readReceiptFilters(context, params);
  const { from, to } = filters;
  const projectId = project?.id ?? "all";
  const clientId = client?.id ?? "all";
  const page = parsePage(params.page);
  const searchState = { from, to, projectId, clientId, kind, method };
  const filtered =
    from !== defaults.from ||
    to !== defaults.to ||
    projectId !== "all" ||
    clientId !== "all" ||
    kind !== "all" ||
    method !== "all";

  const exportQuery = new URLSearchParams(
    Object.entries(searchState).filter(([, value]) => value !== "all"),
  );

  // Filters sit above everything they drive (totals, chart and table) and stay mounted while the data reloads.
  return (
    <PageShell className="gap-4">
      <PageHeader
        page="finance"
        actions={
          <ExportDataLink
            href={`/api/finance/export?${exportQuery}`}
            label="Изтегли в Excel"
            fileLabel="Плащания · Excel"
          />
        }
      />
      {context.features.vertical === "legal" ? (
        <FeesSwitch current="payments" />
      ) : (
        <PaymentsSwitch current="received" />
      )}
      <FinanceToolbar
        filters={searchState}
        defaults={defaults}
        project={project}
        client={client}
      />
      <Suspense
        key={JSON.stringify({ ...searchState, page })}
        fallback={<FinanceContentSkeleton />}
      >
        <FinanceContent
          context={context}
          filters={filters}
          filtered={filtered}
          page={page}
          searchState={searchState}
        />
      </Suspense>
    </PageShell>
  );
}
