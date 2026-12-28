"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Building2, CircleUserRound, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

const personal = [
  { href: "/app/settings", label: "Профил и вход", icon: CircleUserRound },
  {
    href: "/app/settings/notifications",
    label: "Известия по имейл",
    icon: Bell,
  },
  { href: "/app/settings/privacy", label: "Данни и профил", icon: ShieldCheck },
];

/** The side menu on desktop; phones get the flat list of `SettingsPanes` instead. */
export function SettingsNav({
  owner,
  companyLabel = "Фирма",
}: {
  owner: boolean;
  companyLabel?: string;
}) {
  const pathname = usePathname();
  const groups = [
    { label: "Лични", items: personal },
    ...(owner
      ? [
          {
            label: companyLabel,
            items: [
              {
                href: "/app/settings/organization",
                label: companyLabel,
                icon: Building2,
              },
            ],
          },
        ]
      : []),
  ];
  return (
    <nav aria-label="Настройки" className="hidden flex-col gap-6 lg:flex">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {group.label}
          </p>
          {group.items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl border px-3 text-sm font-medium whitespace-nowrap transition border-transparent",
                  active
                    ? "border-primary/30 bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className={cn("size-4", active && "text-blue")} />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
