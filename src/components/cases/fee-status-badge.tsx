import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { feeStatusLabels, type FeeStatus } from "@/modules/cases/fees";

const variants: Record<FeeStatus, BadgeVariant> = {
  paid: "ok-tint",
  late: "danger-soft",
  partial: "warning-soft",
  unpaid: "stone-soft",
};

/** Green paid, amber partly paid, red overdue, grey unpaid. */
export function FeeStatusBadge({ status }: { status: FeeStatus }) {
  return <Badge variant={variants[status]}>{feeStatusLabels[status]}</Badge>;
}
