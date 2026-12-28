import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { todayInWords } from "@/lib/dates";
import { ReleasedRequestCards } from "@/components/feature-requests/dashboard-cards";
import {
  DashboardContent,
  DashboardContentSkeleton,
} from "./dashboard-content";
import { LegalDashboard, LegalDashboardSkeleton } from "./legal-dashboard";

export const metadata: Metadata = { title: "Днес" };

export default async function DashboardPage() {
  const context = await requireTenantContext();
  const legal = context.features.vertical === "legal";
  return (
    <PageShell>
      <PageHeader page="dashboard" description={todayInWords()} />
      <Suspense fallback={null}>
        <ReleasedRequestCards context={context} />
      </Suspense>
      <Suspense
        fallback={
          legal ? <LegalDashboardSkeleton /> : <DashboardContentSkeleton />
        }
      >
        {legal ? (
          <LegalDashboard context={context} />
        ) : (
          <DashboardContent context={context} />
        )}
      </Suspense>
    </PageShell>
  );
}
