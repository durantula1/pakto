"use client";

import { createContext, useContext } from "react";

import type { Vertical } from "@/db/schema";
import { termsFor, type Terms } from "@/lib/terms";

const VerticalContext = createContext<Vertical>("general");

/** Gives client components the firm's words; the layout sets it from the tenant context. */
export function TermsProvider({
  vertical,
  children,
}: {
  vertical: Vertical;
  children: React.ReactNode;
}) {
  return (
    <VerticalContext.Provider value={vertical}>
      {children}
    </VerticalContext.Provider>
  );
}

export function useVertical(): Vertical {
  return useContext(VerticalContext);
}

export function useTerms(): Terms {
  return termsFor(useContext(VerticalContext));
}
