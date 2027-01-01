import { Badge } from "@/components/ui/badge";

/** A law firm's client: green active, grey in the archive. */
export function ClientStatusBadge({ archived }: { archived: boolean }) {
  return (
    <Badge variant={archived ? "stone-soft" : "ok-tint"}>
      {archived ? "В архива" : "Активен"}
    </Badge>
  );
}
