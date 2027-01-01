import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { caseState, type CaseState } from "@/modules/cases/labels";

const variants: Record<CaseState, BadgeVariant> = {
  active: "ok-tint",
  reserved: "warning-soft",
  suspended: "info-soft",
  completed: "stone-soft",
  archived: "stone-soft",
};

const labels: Record<CaseState, string> = {
  active: "Активно",
  reserved: "Чака решение",
  suspended: "Спряно",
  completed: "Приключено",
  archived: "В архива",
};

/** The state of a law firm's case: green active, amber waiting for a decision, blue suspended, grey finished. */
export function CaseStatusBadge(props: {
  status: string;
  suspended?: boolean;
  reserved?: boolean;
  className?: string;
}) {
  const state = caseState(props);
  return (
    <Badge variant={variants[state]} className={props.className}>
      {labels[state]}
    </Badge>
  );
}
