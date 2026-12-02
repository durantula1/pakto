import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * A law firm has one "Хонорари" item in the menu: the fees of every case and the payments received
 * are two views of it, switched here.
 */
export function FeesSwitch({ current }: { current: "fees" | "payments" }) {
  const items = [
    { id: "fees", href: "/app/fees", label: "Хонорари" },
    { id: "payments", href: "/app/finance", label: "Плащания" },
  ] as const;
  return (
    <nav aria-label="Хонорари" className="flex w-fit border border-ink">
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          aria-current={item.id === current ? "page" : undefined}
          className={cn(
            "border-r border-ink px-4 py-2 text-sm last:border-r-0",
            item.id === current
              ? "bg-ink font-medium text-paper"
              : "hover:bg-muted",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
