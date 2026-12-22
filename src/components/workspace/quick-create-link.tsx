"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CirclePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type QuickCreateItem = { href: string; label: string };

const className =
  "mx-auto grid size-12 -translate-y-4 place-items-center bg-primary text-primary-foreground shadow-[6px_6px_0_var(--ink)] ring-4 ring-card";

/**
 * The "+" of the phone's bottom bar: one thing to create opens at once, several open a short menu. Opened
 * from a project, a new offer, change or event is already for that project.
 */
export function QuickCreateLink({ items }: { items: QuickCreateItem[] }) {
  const router = useRouter();
  const projectId = /^\/app\/projects\/([0-9a-f-]{36})$/.exec(
    usePathname(),
  )?.[1];
  const target = (href: string) =>
    projectId && /^\/app\/(offers\/|calendar)/.test(href)
      ? `${href}${href.includes("?") ? "&" : "?"}projectId=${projectId}`
      : href;
  const [only] = items;
  if (!only) return <span />;
  if (items.length === 1)
    return (
      <Link
        href={target(only.href)}
        prefetch={true}
        aria-label={only.label}
        className={className}
      >
        <CirclePlus className="size-6" />
      </Link>
    );
  return (
    <DropdownMenuTrigger>
      <Button
        type="button"
        aria-label="Добави"
        className={cn(className, "rounded-none p-0")}
      >
        <CirclePlus className="size-6" />
      </Button>
      <DropdownMenu
        placement="top"
        offset={12}
        className="w-56"
        onAction={(key) => router.push(target(String(key)))}
      >
        {items.map((item) => (
          <DropdownMenuItem
            key={item.href}
            id={item.href}
            className="min-h-12 text-base"
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}
