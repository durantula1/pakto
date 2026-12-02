import { Skeleton } from "@/components/ui/skeleton";
import { FeesSwitch } from "@/components/workspace/fees-switch";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";

/** The fees page's frame while it loads: the four totals, then the list of fees. */
export default function FeesLoading() {
  return (
    <PageShell loading className="gap-5">
      <PageHeader page="fees" variant="hidden" />
      <FeesSwitch current="fees" />
      <div className="grid border border-ink bg-card sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-2 border-b border-ink p-4 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
          >
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-28" />
          </div>
        ))}
      </div>
      <ul className="border-t border-ink">
        {Array.from({ length: 5 }, (_, index) => (
          <li
            key={index}
            className="flex items-center gap-4 border-b px-1 py-3"
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-56 max-w-full" />
              <Skeleton className="h-3 w-40 max-w-full" />
            </div>
            <Skeleton className="h-4 w-16" />
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
