"use client";

import Form from "next/form";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { startNavigationProgress } from "@/components/workspace/navigation-progress";

const FilterSubmitContext = createContext<() => void>(() => {});

/** Sends the filters after a choice; outside a `FilterForm` (a dialog, say) it does nothing. */
export const useFilterSubmit = () => useContext(FilterSubmitContext);

const TYPING_PAUSE = 350;

/**
 * GET form for list filters. `next/form` submits as a client navigation (the layout stays,
 * the list's skeleton shows) instead of the full page reload a plain `<form>` does. It sends itself:
 * a choice at once, typing after a short pause; Enter still works. The address is replaced, so
 * "Назад" leaves the list instead of undoing the search letter by letter.
 */
export function FilterForm({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // Sent after the render, when the hidden inputs already hold the new choice.
  const [chosen, setChosen] = useState(0);
  useEffect(() => {
    if (chosen) formRef.current?.requestSubmit();
  }, [chosen]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <FilterSubmitContext value={() => setChosen((count) => count + 1)}>
      <Form
        ref={formRef}
        action={pathname}
        replace
        scroll={false}
        className={className}
        onInput={(event) => {
          // Only the search box: the text inside a combobox is not a filter until something is picked.
          if (
            !(event.target instanceof HTMLInputElement) ||
            event.target.name !== "q"
          )
            return;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(
            () => formRef.current?.requestSubmit(),
            TYPING_PAUSE,
          );
        }}
        onSubmit={(event) => {
          window.clearTimeout(timer.current);
          const params = new URLSearchParams();
          for (const [key, value] of new FormData(event.currentTarget))
            if (typeof value === "string") params.append(key, value);
          startNavigationProgress(`${pathname}?${params}`);
        }}
      >
        {children}
      </Form>
    </FilterSubmitContext>
  );
}
