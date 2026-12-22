import Link from "next/link";

import { cn } from "@/lib/utils";

/** A company's "Плащания": what came in and what is still owed are two views of it, switched here. */
export function PaymentsSwitch({
  current,
}: {
  current: "received" | "expected";
}) {
  return (
    <ViewSwitch
      label="Плащания"
      current={current}
      items={[
        { id: "received", href: "/app/finance", label: "Получени" },
        {
          id: "expected",
          href: "/app/finance/expected",
          label: "Кой ти дължи",
        },
      ]}
    />
  );
}

/**
 * A law firm has one "Хонорари" item in the menu: the fees of every case and the payments received
 * are two views of it, switched here.
 */
export function FeesSwitch({ current }: { current: "fees" | "payments" }) {
  return (
    <ViewSwitch
      label="Хонорари"
      current={current}
      items={[
        { id: "fees", href: "/app/fees", label: "Хонорари" },
        { id: "payments", href: "/app/finance", label: "Плащания" },
      ]}
    />
  );
}

function ViewSwitch({
  label,
  current,
  items,
}: {
  label: string;
  current: string;
  items: { id: string; href: string; label: string }[];
}) {
  return (
    <nav aria-label={label} className="flex w-fit border border-ink">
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
