import Link from "next/link";

import { cn } from "@/lib/utils";

/** The admin's pages: the metrics, the feature requests and the email campaign. */
export function AdminTabs({
  active,
  newRequests,
}: {
  active: "overview" | "requests" | "outreach";
  newRequests?: number;
}) {
  const tabs = [
    { key: "overview", href: "/app/admin", label: "Преглед" },
    {
      key: "requests",
      href: "/app/admin/requests",
      label: "Заявки за функции",
    },
    { key: "outreach", href: "/app/admin/outreach", label: "Кампания" },
  ] as const;
  return (
    <nav aria-label="Админ" className="flex border-b border-ink">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={cn(
            "-mb-px border border-transparent border-b-0 px-3.5 py-2.5 text-sm whitespace-nowrap",
            active === tab.key && "border-ink bg-background font-semibold",
          )}
        >
          {tab.label}
          {tab.key === "requests" && newRequests ? (
            <span className="ml-1.5 bg-blue px-1.5 py-0.5 font-mono text-2xs text-white">
              {newRequests} нови
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
