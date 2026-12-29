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
  if (pathname === "/app" || pathname.startsWith("/app/")) {
    // At the bottom: the top right corner holds the page's actions, and a "created" toast covered the next one.
    return (
      <Toaster
        richColors={false}
        position="bottom-right"
        visibleToasts={3}
        toastOptions={{
          style: {
            borderRadius: 0,
            borderColor: "var(--ink)",
            boxShadow: "none",
          },
          classNames: {
            success: "[&_[data-icon]]:text-ok",
            error: "[&_[data-icon]]:text-late",
            warning: "[&_[data-icon]]:text-warn",
          },
        }}
        mobileOffset={{ bottom: "calc(var(--mobile-bar) + 1rem)" }}
      />
    );
  }
  return <Toaster richColors position="top-right" visibleToasts={3} />;
}
