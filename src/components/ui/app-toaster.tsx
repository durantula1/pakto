"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

/** Public marketing pages never show a toast, so they do not download sonner at all. */
const marketingPaths = new Set([
  "/",
  "/advokati",
  "/faq",
  "/privacy",
  "/terms",
]);

// Its own chunk, loaded after hydration on the pages that can toast (the app, the portal, sign-in…).
const Toaster = dynamic(() => import("./sonner").then((mod) => mod.Toaster), {
  ssr: false,
});

export function AppToaster() {
  const pathname = usePathname();
  if (marketingPaths.has(pathname)) return null;
  return <Toaster richColors position="top-right" visibleToasts={3} />;
}
