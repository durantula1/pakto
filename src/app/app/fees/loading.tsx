import { Skeleton } from "@/components/ui/skeleton";
import { DataTableSkeleton } from "@/components/workspace/data-table";
import { FeesSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { FeeTotals, feeColumns, feesTableClassName } from "./fees-frame";

/** The fees page's frame while it loads: the four totals, the filters, then the table. */
export default function FeesLoading() {
  return (
    <PageShell loading className="gap-4">
      <PageHeader page="fees" />
      <FeesSwitch current="fees" />
      <FeeTotals
        items={[
          "Остава за плащане",
          "Просрочени",
          "Получено този месец",
          "Получено тази година",
        ].map((label) => ({
          label,
          value: <Skeleton className="h-6 w-28" />,
        }))}
      />
      <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2">
        {["sm:w-52", "sm:w-52", "sm:w-24", "sm:w-36"].map((width, index) => (
          <Skeleton key={index} className={`h-8 max-sm:h-11 ${width}`} />
        ))}
      </div>
      <DataTableSkeleton
        label="Хонорари"
        columns={feeColumns(false)}
        density="compact"
        className={feesTableClassName}
      />
    </PageShell>
  );
}
