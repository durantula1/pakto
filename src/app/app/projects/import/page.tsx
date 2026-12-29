import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CaseImport } from "@/components/cases/case-import";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { listClientNames } from "@/modules/cases/client-names";
import { getLookupLists } from "@/modules/epep/sync";

export const metadata: Metadata = { title: "Зареди много дела" };
/** The reading of the loaded cases runs after the last save. */
export const maxDuration = 600;

/** A law firm starts with its current cases from a list instead of typing them one by one. */
export default async function ImportCasesPage() {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal" || !can(context, "projects.create"))
    notFound();
  const [courts, clients] = await Promise.all([
    getLookupLists().then(
      (lists) => lists.courts,
      () => [],
    ),
    listClientNames(context),
  ]);
  return (
    <PageShell>
      <PageHeader
        page="importCases"
        back={{ href: "/app/projects", label: "Дела" }}
      />
      <CaseImport courts={courts} clients={clients} />
    </PageShell>
  );
}
