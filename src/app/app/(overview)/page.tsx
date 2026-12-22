import type { Metadata } from "next";
import { Suspense } from "react";

import {
  PageAction,
  PageHeader,
} from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { ReleasedRequestCards } from "@/components/feature-requests/dashboard-cards";
import {
  DashboardContent,
  DashboardContentSkeleton,
} from "./dashboard-content";
import { LegalDashboard, LegalDashboardSkeleton } from "./legal-dashboard";

export const metadata: Metadata = { title: "Работен преглед" };

export default async function DashboardPage() {
  const context = await requireTenantContext();
  const legal = context.features.vertical === "legal";
  const action = legal ? (
    <>
      {context.features.calendar ? (
        <PageAction href="/app/calendar?new=hearing" hideOnMobile secondary>
          Заседание или срок
        </PageAction>
      ) : null}
      {can(context, "projects.create") ? (
        <PageAction href="/app/projects?new=1" hideOnMobile>
          Ново дело
        </PageAction>
      ) : null}
    </>
  ) : can(context, "offers.edit") ? (
    <PageAction href="/app/offers/new" hideOnMobile>
      Нова оферта
    </PageAction>
  ) : null;
  return (
    <PageShell>
      <PageHeader page="dashboard" actions={action} />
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
