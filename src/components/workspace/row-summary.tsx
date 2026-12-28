import type { ReactNode } from "react";

/**
 * A list row on a phone, in two lines: the name with one figure on the right, then whose it is with
 * what is happening. Pass it as `summary` to a `DataTable` row.
 */
export function RowSummary({
  title,
  aside,
  detail,
  state,
}: {
  title: ReactNode;
  /** An amount or a date, right of the name. */
  aside?: ReactNode;
  detail?: ReactNode;
  /** The status badge or a few words, right of the detail. */
  state?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="line-clamp-2 min-w-0 leading-snug font-semibold">
          {title}
        </span>
        {aside ? (
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {aside}
          </span>
        ) : null}
      </div>
      {detail || state ? (
        <div className="flex min-h-6 items-center justify-between gap-3 text-sm text-muted-foreground">
          <span className="min-w-0 truncate">{detail}</span>
          {state ? <span className="shrink-0">{state}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
