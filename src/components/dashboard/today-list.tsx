"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Rows a section of the home screen shows before "Покажи всички". */
const SHOWN = 5;

/** One part of "Днес": a title with a count and its rows. Renders nothing without rows, unless `empty` says why. */
export function TodaySection({
  title,
  tone,
  rows,
  empty,
  className,
  quiet = false,
  hint,
}: {
  title: string;
  tone?: "late";
  rows: ReactNode[];
  empty?: ReactNode;
  className?: string;
  /** Softer lines and a smaller title (law firms); a late section gets a red edge and a tint. */
  quiet?: boolean;
  /** One line under the rows, such as what the colours mean. */
  hint?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  if (!rows.length && !empty) return null;
  return (
    <section
      className={cn(
        "min-w-0",
        quiet &&
          tone === "late" &&
          "border-l-4 border-late bg-late-tint/60 px-4 pt-3 pb-1 [&_li:last-child]:border-b-0",
        className,
      )}
    >
      <h2
        className={cn(
          "flex items-baseline justify-between border-b pb-2 font-bold tracking-tight",
          quiet ? "text-base" : "border-ink text-lg",
          tone === "late" && "text-late",
        )}
      >
        {title}
        {rows.length ? (
          <span className="font-mono text-sm font-normal text-muted-foreground">
            {rows.length}
          </span>
        ) : null}
      </h2>
      {rows.length ? (
        <ul>{all ? rows : rows.slice(0, SHOWN)}</ul>
      ) : (
        <div className="border-b py-4 text-sm text-muted-foreground">
          {empty}
        </div>
      )}
      {rows.length > SHOWN && !all ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-11 text-sm font-medium text-blue underline-offset-4 hover:underline"
        >
          Покажи всички ({rows.length})
        </button>
      ) : null}
      {hint && rows.length ? (
        <p className="pt-2 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </section>
  );
}

/** What it is, whose it is, and on the right the one thing to do about it. */
export function TodayRow({
  href,
  title,
  detail,
  tag,
  note,
  aside,
  action,
  late = false,
  lead,
}: {
  href: string;
  title: ReactNode;
  detail?: ReactNode;
  /** A small coloured word in front of the detail. */
  tag?: ReactNode;
  /** A second line under the detail. */
  note?: ReactNode;
  /** A date or an amount on the right. */
  aside?: ReactNode;
  /** A word ("Виж") or a control of its own, such as the reminder button. */
  action?: ReactNode;
  late?: boolean;
  /** Before the title: a task's box or the hour. */
  lead?: ReactNode;
}) {
  const word = typeof action === "string";
  return (
    <li className="flex items-center gap-3 border-b">
      {lead}
      <Link
        href={href}
        className="group/row flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-snug font-medium group-hover/row:underline">
            {title}
          </span>
          {tag ? (
            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              {tag}
              <span className="truncate">{detail}</span>
            </span>
          ) : detail ? (
            <span className="block truncate text-sm text-muted-foreground">
              {detail}
            </span>
          ) : null}
          {note ? (
            <span className="block text-xs text-muted-foreground">{note}</span>
          ) : null}
        </span>
        {aside ? (
          <span
            className={cn(
              "shrink-0 text-right text-sm tabular-nums",
              late ? "font-semibold text-late" : "text-muted-foreground",
            )}
          >
            {aside}
          </span>
        ) : null}
        {word ? (
          <span className="shrink-0 border border-ink bg-card px-3 py-2 text-sm font-semibold group-hover/row:bg-muted">
            {action}
          </span>
        ) : null}
      </Link>
      {word ? null : action}
    </li>
  );
}

/** The hour in front of a meeting or hearing, as wide as a task's box so the titles line up. */
export function TodayTime({
  children,
  late = false,
}: {
  children: ReactNode;
  late?: boolean;
}) {
  return (
    <span
      className={cn(
        "w-12 shrink-0 font-mono text-sm tabular-nums",
        late && "font-semibold text-late-ink",
      )}
    >
      {children}
    </span>
  );
}

export type TodayTotal = { label: string; value: string; href: string };

/** The few numbers of the firm, last on the screen: they are read once in a while, the list every day. */
export function TodayTotals({
  items,
  quiet = false,
}: {
  items: TodayTotal[];
  /** Softer lines and smaller numbers (law firms). */
  quiet?: boolean;
}) {
  if (!items.length) return null;
  return (
    <div
      className={cn(
        "grid grid-cols-2 border bg-card sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none",
        !quiet && "border-ink",
      )}
    >
      {items.map((item, index) => (
        <Link
          key={item.label}
          href={item.href}
          className={cn(
            "min-w-0 p-4 hover:bg-muted sm:border-t-0 sm:not-first:border-l",
            index % 2 === 1 && "max-sm:border-l",
            index > 1 && "max-sm:border-t",
            items.length % 2 === 1 &&
              index === items.length - 1 &&
              "max-sm:col-span-2",
            !quiet && "border-ink",
          )}
        >
          <span
            className={cn(
              "block text-xl font-bold tracking-tight tabular-nums",
              !quiet && "sm:text-2xl",
            )}
          >
            {item.value}
          </span>
          <span className="block text-sm text-muted-foreground">
            {item.label}
          </span>
        </Link>
      ))}
    </div>
  );
}
