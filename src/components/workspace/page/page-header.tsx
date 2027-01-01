import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

import {
  pageCopyFor,
  type WorkspacePage,
} from "@/components/workspace/page-copy";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { termsFor } from "@/lib/terms";
import { cn } from "@/lib/utils";

const backClassName =
  "self-start text-sm text-muted-foreground hover:text-foreground";

/**
 * The one header for list, form and dashboard pages. It renders from static copy only,
 * so `loading.tsx` shows the exact same header while the page's data streams in. The firm type
 * (a law firm says "Дела") comes from the tenant context the layout has already read.
 */
export async function PageHeader({
  page,
  back,
  actions,
  description,
}: {
  page: WorkspacePage;
  /** Omit `href` in loading states, where the real target is not known yet. */
  back?: { href?: string; label: string };
  actions?: ReactNode;
  /** In place of the page's fixed subtitle, such as today's date. */
  description?: string;
}) {
  const context = await getOptionalTenantContext();
  const copy = pageCopyFor(page, termsFor(context?.features.vertical));
  const subtitle = description ?? copy.description;
  return (
    <div className="flex flex-col gap-4">
      {back ? (
        back.href ? (
          <Link href={back.href} className={backClassName}>
            ← {back.label}
          </Link>
        ) : (
          <span className={backClassName}>← {back.label}</span>
        )
      ) : null}
      {/* One row on phones too: the title and its "Нов" button; a long title pushes the button below. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-4 sm:items-end">
        <div className="min-w-0">
          <h1
            className={cn(
              "leading-[0.95] font-black tracking-[-0.05em]",
              // Lawyers asked for a quieter page: the title keeps its phone size on a computer, and "Днес" a smaller one.
              context?.features.vertical !== "legal"
                ? "text-3xl sm:text-5xl"
                : page === "dashboard"
                  ? "text-2xl"
                  : "text-3xl",
            )}
          >
            {copy.title}
          </h1>
          {subtitle ? (
            <p className="mt-2 max-w-2xl sm:mt-3 text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 max-lg:[&:not(:has(>:not(.hidden)))]:hidden">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Primary "create" link in a page header. Hide it on mobile only where the bottom bar offers the same action. */
export function PageAction({
  href,
  children,
  hideOnMobile = false,
  secondary = false,
}: {
  href: string;
  children: ReactNode;
  hideOnMobile?: boolean;
  /** Next to the page's main action. */
  secondary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "min-h-10 items-center gap-2 px-4 text-sm font-semibold",
        secondary
          ? "border border-ink bg-card hover:bg-muted"
          : "bg-primary text-primary-foreground hover:bg-ink",
        hideOnMobile ? "hidden lg:inline-flex" : "inline-flex",
      )}
    >
      <Plus className="size-4" /> {children}
    </Link>
  );
}
