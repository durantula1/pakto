"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarClock,
  CalendarDays,
  CheckSquare,
  CirclePlus,
  Contact,
  FilePenLine,
  FileText,
  FolderKanban,
  Gavel,
  MailCheck,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useVertical } from "@/components/workspace/terms-provider";
import { startNavigationProgress } from "@/components/workspace/navigation-progress";

const icons = {
  offer: FileText,
  change: FilePenLine,
  task: CheckSquare,
  project: FolderKanban,
  client: Contact,
  meeting: CalendarDays,
  hearing: Gavel,
  deadline: CalendarClock,
  courtMessage: MailCheck,
} satisfies Record<string, LucideIcon>;

/** Something the member can create; the server layout keeps only what their rights and modules allow. */
export type NewItem = { kind: keyof typeof icons; href: string; label: string };

/** Opened from a project, everything that belongs to a project is already for that one. */
function useNewItems(items: NewItem[]) {
  const projectId = /^\/app\/projects\/([0-9a-f-]{36})$/.exec(
    usePathname(),
  )?.[1];
  if (!projectId) return { items, inProject: false };
  const here = items
    .filter((item) => item.kind !== "project" && item.kind !== "client")
    .map((item) => ({
      ...item,
      href:
        item.kind === "task"
          ? `/app/projects/${projectId}?tab=tasks&new=1`
          : `${item.href}${item.href.includes("?") ? "&" : "?"}projectId=${projectId}`,
    }));
  // Without rights in the project the list would be empty, so the general one stays.
  return here.length
    ? { items: here, inProject: true }
    : { items, inProject: false };
}

/** The "+" of the phone's bottom bar: the same "Ново" list on every screen. */
export function NewSheet({ items: all }: { items: NewItem[] }) {
  const [open, setOpen] = useState(false);
  const legal = useVertical() === "legal";
  const { items, inProject } = useNewItems(all);
  if (!all.length) return <span />;
  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        type="button"
        aria-label="Ново"
        className="mx-auto grid size-12 -translate-y-4 place-items-center rounded-none bg-primary p-0 text-primary-foreground shadow-[6px_6px_0_var(--ink)] ring-4 ring-card"
      >
        <CirclePlus className="size-6" />
      </Button>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="px-5 pt-5 pb-0">
          <SheetTitle className="text-xl font-bold tracking-tight">
            Ново
          </SheetTitle>
          <SheetDescription className={inProject ? undefined : "sr-only"}>
            {inProject
              ? legal
                ? "За това дело"
                : "За този проект"
              : "Избери какво да добавиш."}
          </SheetDescription>
        </SheetHeader>
        <ul className="border-t border-ink">
          {items.map((item) => {
            const Icon = icons[item.kind];
            return (
              <li key={item.kind} className="border-b last:border-b-0">
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-14 items-center gap-4 px-5 text-base font-semibold hover:bg-muted"
                >
                  <Icon className="size-5 text-blue" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </SheetTrigger>
  );
}

/** "Ново" on top of the desktop sidebar: the same list as a menu. */
export function NewMenu({ items: all }: { items: NewItem[] }) {
  const router = useRouter();
  const { items } = useNewItems(all);
  if (!all.length) return null;
  return (
    <DropdownMenuTrigger>
      <Button
        type="button"
        aria-label="Ново"
        className="h-10 w-full justify-center gap-2 font-semibold lg:group-data-[sidebar=collapsed]/shell:px-0"
      >
        <Plus className="size-4" />
        <span className="lg:group-data-[sidebar=collapsed]/shell:hidden">
          Ново
        </span>
      </Button>
      <DropdownMenu
        placement="bottom start"
        className="w-60"
        onAction={(key) => {
          startNavigationProgress(String(key));
          router.push(String(key));
        }}
      >
        {items.map((item) => {
          const Icon = icons[item.kind];
          return (
            <DropdownMenuItem
              key={item.kind}
              id={item.href}
              textValue={item.label}
              className="min-h-10"
            >
              <Icon /> {item.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}
