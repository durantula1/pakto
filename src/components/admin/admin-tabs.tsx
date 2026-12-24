import Link from "next/link";

import { cn } from "@/lib/utils";

/** The admin's pages: the metrics, the feature requests, the survey and the email campaign. */
export function AdminTabs({
  active,
  newRequests,
}: {
  active: "overview" | "requests" | "survey" | "outreach";
  newRequests?: number;
}) {
  const tabs = [
    { key: "overview", href: "/app/admin", label: "Преглед" },
    {
      key: "requests",
      href: "/app/admin/requests",
      label: "Заявки за функции",
    },
    { key: "survey", href: "/app/admin/survey", label: "Анкета" },
    { key: "outreach", href: "/app/admin/outreach", label: "Кампания" },
  ] as const;
  return (
    <nav
      aria-label="Админ"
      className="flex [scrollbar-width:none] overflow-x-auto shadow-[inset_0_-1px_0_var(--ink)]"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={cn(
            "border border-b-0 border-transparent px-3.5 py-2.5 text-sm whitespace-nowrap",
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
