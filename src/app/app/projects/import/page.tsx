import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CaseImport } from "@/components/cases/case-import";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";

export const metadata: Metadata = { title: "Внеси дела" };

/** A law firm starts with its current cases from a spreadsheet instead of typing them one by one. */
export default async function ImportCasesPage() {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal" || !can(context, "projects.create"))
    notFound();
  return (
    <PageShell>
      <PageHeader
        page="importCases"
        back={{ href: "/app/projects", label: "Дела" }}
      />
      <CaseImport />
    </PageShell>
  );
}
