import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";

export default function RequestsLoading() {
  return (
    <PageShell loading>
      <PageHeader page="requests" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
    </PageShell>
  );
}
