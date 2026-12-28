import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { isLawFirm } from "@/lib/authz/vertical";
import { todayInWords } from "@/lib/dates";
import { DashboardContentSkeleton } from "./dashboard-content";
import { LegalDashboardSkeleton } from "./legal-dashboard";

// Lives in the (overview) group so it only covers /app, not every nested workspace route.
export default async function DashboardLoading() {
  return (
    <PageShell loading>
      <PageHeader page="dashboard" description={todayInWords()} />
      {(await isLawFirm()) ? (
        <LegalDashboardSkeleton />
      ) : (
        <DashboardContentSkeleton />
      )}
    </PageShell>
  );
}
