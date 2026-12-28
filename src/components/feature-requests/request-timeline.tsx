import { cn } from "@/lib/utils";
import {
  statusLabels,
  statusPath,
  type FeatureRequestStatus,
} from "@/modules/feature-requests/labels";

function shortDate(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}

/** "Докъде е стигнала": the steps done (with their dates), the current one in blue, the rest dashed. */
export function RequestTimeline({
  status,
  events,
  dueOn,
}: {
  status: FeatureRequestStatus;
  events: { status: FeatureRequestStatus; at: string }[];
  dueOn: string | null;
}) {
  const when = new Map<FeatureRequestStatus, string>();
  for (const event of events) when.set(event.status, event.at);
  const declined = status === "declined";
  const reached = declined ? -1 : statusPath.indexOf(status);
  const steps: FeatureRequestStatus[] = declined
    ? [...statusPath.filter((step) => when.has(step)), "declined"]
    : statusPath;

  return (
    <div className="self-start border border-ink px-5 py-4">
      <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
        Докъде е стигнала
      </span>
      <ol className="relative mt-4 flex flex-col gap-4 pl-7 before:absolute before:top-1.5 before:bottom-1.5 before:left-1.5 before:w-px before:bg-ink">
        {steps.map((step, index) => {
          const current = step === status;
          const done = declined ? !current : index < reached;
          const at = when.get(step);
          return (
            <li
              key={step}
              className={cn(
                "relative",
                !done && !current && "text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute top-1 -left-7 size-3 border border-ink bg-background",
                  done && "bg-ink",
                  current && !declined && "border-blue bg-blue",
                  current && declined && "border-late bg-late",
                  !done && !current && "border-dashed",
                )}
              />
              <b
                className={cn(
                  "block text-sm",
                  current && !declined && "text-blue",
                  current && declined && "text-late",
                )}
              >
                {statusLabels[step]}
              </b>
              <span className="text-xs text-muted-foreground">
                {at
                  ? shortDate(at)
                  : step === "released"
                    ? "ще ти пишем по имейл"
                    : ""}
                {step === "planned" && dueOn && (done || current)
                  ? ` · срок до ${shortDate(dueOn)}`
                  : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 border-t border-hairline pt-3 text-xs text-muted-foreground">
        Когато функцията е пусната, всички в екипа получават известие, а по
        имейл всеки, който не го е изключил в Настройки → Известия по имейл.
      </p>
    </div>
  );
}
