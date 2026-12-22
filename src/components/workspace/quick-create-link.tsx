"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CirclePlus } from "lucide-react";

/** The "+" of the phone's bottom bar. Opened from a project, a new offer or change is already for that project. */
export function QuickCreateLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const projectId = /^\/app\/projects\/([0-9a-f-]{36})$/.exec(
    usePathname(),
  )?.[1];
  const target =
    projectId && href.startsWith("/app/offers/")
      ? `${href}?projectId=${projectId}`
      : href;
  return (
    <Link
      href={target}
      prefetch={true}
      aria-label={label}
      className="mx-auto grid size-12 -translate-y-4 place-items-center bg-primary text-primary-foreground shadow-[6px_6px_0_var(--ink)] ring-4 ring-card"
    >
      <CirclePlus className="size-6" />
    </Link>
  );
}
