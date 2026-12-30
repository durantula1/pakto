"use client";

import { useEffect } from "react";

import { recordAppOpenAction } from "@/modules/app-opens/actions";

/**
 * Notes that Pakto was opened from its icon on a phone, at most once a day per device. A browser tab and an
 * installed Pakto on a computer are not counted.
 */
export function AppOpenTracker({ account }: { account: string }) {
  useEffect(() => {
    const record = () => {
      const installed =
        matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const platform = /iPhone|iPod/.test(navigator.userAgent)
        ? "iphone"
        : /Android/.test(navigator.userAgent)
          ? "android"
          : null;
      if (!installed || !platform || document.visibilityState !== "visible")
        return;
      const key = `pakto:app-open:${account}`;
      const today = new Date().toDateString();
      try {
        if (localStorage.getItem(key) === today) return;
        localStorage.setItem(key, today);
      } catch {
        // Private mode: recorded at every load, the row is the same.
      }
      void recordAppOpenAction(platform).catch(() => {
        try {
          localStorage.removeItem(key);
        } catch {}
      });
    };
    record();
    // An installed app stays in memory for days and comes back without loading again.
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [account]);
  return null;
}
