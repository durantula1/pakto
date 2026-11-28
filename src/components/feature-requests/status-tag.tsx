import { cn } from "@/lib/utils";
import {
  statusLabels,
  statusTagClassName,
  type FeatureRequestStatus,
} from "@/modules/feature-requests/labels";

export function RequestStatusTag({
  status,
  className,
}: {
  status: FeatureRequestStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block px-1.5 py-0.5 font-mono text-2xs tracking-[0.06em] whitespace-nowrap uppercase",
        statusTagClassName[status],
        className,
      )}
    >
      {statusLabels[status]}
    </span>
  );
}
