"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

/** A tab as a row of the phone's list: its name, one line about its state and how many wait. */
export type DetailSection = {
  id: string;
  label: string;
  note?: string;
  tone?: "late" | "blue";
  count?: number;
};

type Detail = {
  select: (tab: string) => void;
  open: (tab: string) => void;
  close: () => void;
  sections?: DetailSection[];
  /** On phones: the section on screen, or null while the list of sections is. */
  opened: string | null;
};

const DetailContext = createContext<Detail>({
  select: () => {},
  open: () => {},
  close: () => {},
  opened: null,
});

function urlWith(tab: string | null) {
  const url = new URL(window.location.href);
  if (tab) url.searchParams.set("tab", tab);
  else url.searchParams.delete("tab");
  return url;
}

/**
 * Tabs of a detail page (project, document) switch on the client: every panel is already
 * rendered, so a server round trip (re-running all its queries) only to change `?tab=` is
 * wasted. The address says which tab is open (Next follows `history` without asking the server), so a
 * reload, a shared link or the phone's back button opens the same one.
 *
 * With `sections` a phone gets no tab strip: it starts with a list of the sections and opens one at a
 * time, with a way back. `DetailSections` and `DetailPanels` render the two.
 */
export function DetailTabs({
  defaultTab,
  sections,
  children,
}: {
  defaultTab: string;
  sections?: DetailSection[];
  children: ReactNode;
}) {
  const param = useSearchParams().get("tab");
  // The server has already checked the tab the page was opened with; it may differ from the address.
  const [opening] = useState(param);
  const selected = param === null || param === opening ? defaultTab : param;
  const pushed = useRef(false);
  const select = useCallback((tab: string) => {
    window.history.replaceState(null, "", urlWith(tab));
  }, []);
  const open = useCallback((tab: string) => {
    pushed.current = true;
    window.history.pushState(null, "", urlWith(tab));
    window.scrollTo(0, 0);
  }, []);
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, "", urlWith(null));
    pushed.current = false;
  }, []);
  const opened = param === null ? null : selected;
  const value = useMemo(
    () => ({ select, open, close, sections, opened }),
    [select, open, close, sections, opened],
  );
  return (
    <DetailContext value={value}>
      <Tabs
        selectedKey={selected}
        onSelectionChange={(key) => select(String(key))}
        // Lets the page hide its header blocks while a phone shows one section (`group-has-…`).
        data-section-open={sections && opened ? "" : undefined}
      >
        {children}
      </Tabs>
    </DetailContext>
  );
}

/** The phone's first view of a project or case: what is in it and how each part stands. */
export function DetailSections({
  lead,
  children,
}: {
  /** Above the list, such as the next hearing. */
  lead?: ReactNode;
  /** Rows after the sections that open something else, such as the client's access. */
  children?: ReactNode;
}) {
  const { sections, opened, open } = useContext(DetailContext);
  if (!sections || opened) return null;
  return (
    <div className="flex flex-col gap-5 md:hidden">
      {lead}
      <ul className="border-t border-ink">
        {sections.map((section) => (
          <li key={section.id} className="border-b">
            <button
              type="button"
              onClick={() => open(section.id)}
              className={sectionRowClassName}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">
                  {section.label}
                </span>
                {section.note ? (
                  <span
                    className={cn(
                      "block truncate text-sm",
                      section.tone === "late"
                        ? "font-medium text-late"
                        : section.tone === "blue"
                          ? "font-medium text-blue"
                          : "text-muted-foreground",
                    )}
                  >
                    {section.note}
                  </span>
                ) : null}
              </span>
              {section.count ? (
                <span className="font-mono text-sm tabular-nums">
                  {section.count}
                </span>
              ) : null}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
        {children ? <li className="border-b">{children}</li> : null}
      </ul>
    </div>
  );
}

export const sectionRowClassName =
  "flex min-h-16 w-full items-center gap-3 py-2.5 text-left hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

/** The panels; on phones only while a section is open, under its name and the way back. */
export function DetailPanels({ children }: { children: ReactNode }) {
  const { sections, opened, close } = useContext(DetailContext);
  const section = sections?.find((item) => item.id === opened);
  return (
    <div className={cn("min-w-0", !opened && "max-md:hidden")}>
      <div className="flex flex-col items-start gap-2 md:hidden">
        <button
          type="button"
          onClick={close}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-blue"
        >
          <ChevronLeft className="size-4" /> Всички раздели
        </button>
        {section ? (
          <h2 className="text-2xl font-bold tracking-tight">{section.label}</h2>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** A "see all" link inside a panel that opens another tab of the same page. */
export function DetailTabLink({
  tab,
  className,
  children,
}: {
  tab: string;
  className?: string;
  children: ReactNode;
}) {
  const { select } = useContext(DetailContext);
  return (
    <button type="button" className={className} onClick={() => select(tab)}>
      {children}
    </button>
  );
}
