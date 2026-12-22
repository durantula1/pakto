import { FeesSwitch, PaymentsSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { isLawFirm } from "@/lib/authz/vertical";
import {
  FinanceContentSkeleton,
  FinanceToolbarSkeleton,
} from "./finance-content";

export default async function FinanceLoading() {
  const legal = await isLawFirm();
  return (
    <PageShell loading className="gap-4">
      <PageHeader page="finance" />
      {legal ? (
        <FeesSwitch current="payments" />
      ) : (
        <PaymentsSwitch current="received" />
      )}
      <FinanceToolbarSkeleton legal={legal} />
      <FinanceContentSkeleton legal={legal} />
    </PageShell>
  );
}
