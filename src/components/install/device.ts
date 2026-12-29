"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Chrome's own offer to install (Android and desktop Chrome); Safari has none. */
type InstallPrompt = Event & { prompt: () => Promise<unknown> };

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const subscribeOffer = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};
function keep(next: InstallPrompt | null) {
  offer = next;
  listeners.forEach((notify) => notify());
}

/** In the app's layout: Chrome makes the offer once, soon after the page loads, long before anyone opens the steps. */
export function InstallOffer() {
  useEffect(() => {
    const onOffer = (event: Event) => {
      event.preventDefault();
      keep(event as InstallPrompt);
    };
    const onInstalled = () => keep(null);
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

/** Opens Chrome's install question, or null when there is nothing to offer. */
export function useInstallOffer() {
  const current = useSyncExternalStore(
    subscribeOffer,
    () => offer,
    () => null,
  );
  return current
    ? () => {
        // An offer works once; Chrome makes a new one if the person says no.
        keep(null);
        void current.prompt();
      }
    : null;
}

const STANDALONE = "(display-mode: standalone)";
const subscribeStandalone = (notify: () => void) => {
  const query = matchMedia(STANDALONE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** Pakto is open from its icon, not in a browser tab. */
export function useInstalled() {
  return useSyncExternalStore(
    subscribeStandalone,
    () => matchMedia(STANDALONE).matches,
    () => false,
  );
}
