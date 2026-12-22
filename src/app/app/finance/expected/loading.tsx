import { Skeleton } from "@/components/ui/skeleton";
import { PaymentsSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { StatCardSkeleton } from "@/components/workspace/stat-card";

export default function ExpectedPaymentsLoading() {
  return (
    <PageShell loading className="gap-5">
      <PageHeader page="finance" />
      <PaymentsSwitch current="expected" />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCardSkeleton label="Просрочени" hint="blank" />
        <StatCardSkeleton label="До 30 дни" hint="blank" />
        <StatCardSkeleton label="Общо ти дължат" hint="blank" />
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    </PageShell>
  );
}
