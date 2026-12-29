"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  CheckSquare,
  ChevronRight,
  Contact,
  Euro,
  FileText,
  LifeBuoy,
  Lightbulb,
  ListChecks,
  Menu,
  Settings,
  Smartphone,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { useInstalled } from "@/components/install/device";
import { Button } from "@/components/ui/button";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const icons = {
  tasks: CheckSquare,
  offers: FileText,
  calendar: CalendarDays,
  clients: Contact,
  finance: Euro,
  stages: ListChecks,
  catalog: BookOpen,
  team: Users,
} satisfies Record<string, LucideIcon>;

/** A section of the firm that is not in the bottom bar; the server layout builds the list. */
export type MoreTile = {
  icon: keyof typeof icons;
  href: string;
  label: string;
};

/** "Още": the work as large tiles on top, settings and help as plain rows below. */
export function MobileMoreMenu({
  tiles,
  admin,
}: {
  tiles: MoreTile[];
  admin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const installed = useInstalled();
  const rows = [
    { href: "/app/settings", label: "Настройки", icon: Settings },
    { href: "/app/guide", label: "Помощ и връзка с нас", icon: LifeBuoy },
    ...(installed
      ? []
      : [
          {
            href: "/app/guide#telefon",
            label: "Pakto на телефона",
            icon: Smartphone,
          },
        ]),
    { href: "/app/requests", label: "Заяви функция", icon: Lightbulb },
    ...(admin
      ? [{ href: "/app/admin", label: "Админ", icon: ChartNoAxesColumn }]
      : []),
  ];
  const active = [...tiles, ...rows].some((item) =>
    pathname.startsWith(item.href),
  );
  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="ghost"
        className={cn(
          "mx-auto flex h-14 w-full max-w-20 flex-col gap-0.5 rounded-none px-1",
          active
            ? "bg-ink font-semibold text-paper hover:bg-ink hover:text-paper"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Menu className="size-5" />
        <span className="text-xs font-medium">Още</span>
      </Button>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="px-5 pt-5 pb-0">
          <SheetTitle className="text-xl font-bold tracking-tight">
            Още
          </SheetTitle>
          <SheetDescription className="sr-only">
            Всички раздели, които не са в долната лента.
          </SheetDescription>
        </SheetHeader>
        {tiles.length ? (
          <div className="grid grid-cols-2 gap-2 px-5">
            {tiles.map((tile) => {
              const Icon = icons[tile.icon];
              return (
                <Link
                  key={tile.href}
                  href={tile.href}
                  onClick={() => setOpen(false)}
                  aria-current={
                    pathname.startsWith(tile.href) ? "page" : undefined
                  }
                  className="flex min-h-20 flex-col justify-between gap-2 border border-ink bg-card p-3 text-base font-semibold hover:bg-muted aria-[current=page]:bg-ink aria-[current=page]:text-paper"
                >
                  <Icon className="size-5" />
                  {tile.label}
                </Link>
              );
            })}
          </div>
        ) : null}
        <ul className="border-t border-ink">
          {rows.map((row) => (
            <li key={row.href} className="border-b last:border-b-0">
              <Link
                href={row.href}
                onClick={() => setOpen(false)}
                className="flex min-h-13 items-center gap-4 px-5 text-base font-medium hover:bg-muted"
              >
                <row.icon className="size-5 text-muted-foreground" />
                <span className="flex-1">{row.label}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </SheetContent>
    </SheetTrigger>
  );
}
