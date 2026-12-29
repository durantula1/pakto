"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Settings on a phone: one flat list of everything, and each row opens its own screen with a way back.
 * On a desktop the list is the side menu (`SettingsNav`) and the screen is always open beside it. The
 * address `/app/settings` is the profile there and the list here; `?view=profile` opens the profile.
 */
export function SettingsPanes({
  owner,
  legal,
  offers,
  children,
}: {
  owner: boolean;
  legal: boolean;
  /** The offers module exists for this firm. */
  offers: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const list = pathname === "/app/settings" && params.get("view") === null;
  const company = "/app/settings/organization?tab=";
  const groups = [
    {
      label: "Аз",
      rows: [
        [
          "/app/settings?view=profile",
          legal ? "Профил и вход" : "Име, имейл и парола",
        ],
        // Only law firms have push notifications on this page; the others choose e-mails.
        [
          "/app/settings/notifications",
          legal ? "Известия" : "Кои писма получавам",
        ],
        ["/app/settings/privacy", "Изтегли данните си или изтрий профила"],
      ],
    },
    ...(owner
      ? [
          {
            label: legal ? "Кантората" : "Фирмата",
            rows: [
              [`${company}company`, "Име, телефон и лого"],
              [`${company}modules`, "Модули"],
              ...(offers ? [[`${company}offers`, "Оферти"]] : []),
              ...(legal
                ? []
                : [[`${company}deadlines`, "Срокове и писма до клиента"]]),
              [
                `${company}data`,
                legal ? "Данните на кантората" : "Данните на фирмата",
              ],
            ],
          },
        ]
      : []),
  ];
  return (
    <>
      <nav
        aria-label="Настройки"
        className={cn("flex flex-col gap-7 lg:hidden", !list && "hidden")}
      >
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className="border-b border-ink pb-2 text-lg font-bold tracking-tight">
              {group.label}
            </h2>
            <ul>
              {group.rows.map(([href, label]) => (
                <li key={href} className="border-b">
                  <Link
                    href={href!}
                    className="flex min-h-13 items-center justify-between gap-3 text-base font-medium hover:bg-muted"
                  >
                    {label}
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <div
        className={cn(
          "flex max-w-4xl min-w-0 flex-col gap-7",
          list && "max-lg:hidden",
        )}
      >
        <Link
          href="/app/settings"
          className="-mt-3 -mb-4 -ml-1 inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-blue lg:hidden"
        >
          <ChevronLeft className="size-4" /> Всички настройки
        </Link>
        {children}
      </div>
    </>
  );
}
