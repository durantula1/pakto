import Link from "next/link";
import type { ReactNode } from "react";

import type { DataTableColumn } from "@/components/workspace/data-table";
import { cn } from "@/lib/utils";

/** The parts „Хонорари“ and its loading screen share. */

export const feesTableClassName = "[&_tr]:border-hairline";

const money = "text-right whitespace-nowrap tabular-nums";

export function feeColumns(canRemind: boolean): DataTableColumn[] {
  return [
    { id: "client", header: "Клиент" },
    { id: "fee", header: "Хонорар", skeleton: "stack" },
    { id: "due", header: "Падеж", className: "whitespace-nowrap tabular-nums" },
    { id: "amount", header: "Договорено", className: money },
    { id: "paid", header: "Платено", className: money },
    { id: "rest", header: "Остатък", className: money },
    { id: "status", header: "Статус", skeleton: "badge" },
    ...(canRemind
      ? [
          {
            id: "remind",
            header: "",
            skeleton: "none" as const,
            mobile: "actions" as const,
          },
        ]
      : []),
  ];
}

export type FeeTotal = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  late?: boolean;
};

export function FeeTotals({ items }: { items: FeeTotal[] }) {
  return (
    <div className="grid grid-cols-2 gap-px border border-ink bg-ink lg:grid-cols-4">
      {items.map(({ label, value, hint, href, late }) => {
        const content = (
          <>
            <p className="text-sm text-muted-foreground">{label}</p>
            <div
              className={cn(
                "mt-1 flex min-h-8 items-center text-xl font-semibold tracking-tight tabular-nums sm:text-2xl",
                late && "text-late-ink",
              )}
            >
              {value}
            </div>
            <div className="mt-0.5 min-h-4 text-xs text-muted-foreground">
              {hint}
            </div>
          </>
        );
        return href ? (
          <Link
            key={label}
            href={href}
            className="bg-card p-4 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
          >
            {content}
          </Link>
        ) : (
          <div key={label} className="bg-card p-4">
            {content}
          </div>
        );
      })}
    </div>
  );
}
