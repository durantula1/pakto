"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import {
  CONSENT_CHANGE_EVENT,
  CONSENT_OPEN_EVENT,
  isPrivatePath,
  loadGoogleTag,
  openConsentSettings,
  readConsent,
  saveConsent,
  type Consent,
} from "@/lib/analytics/google-ads";
import { posthogEnabled } from "@/lib/analytics/posthog";

/**
 * The cookie banner. The Google tag itself loads on the public pages either way (Consent Mode); this
 * records the choice, which also starts PostHog (`PosthogLoader`). It shows on the first visit to the
 * site or the staff app and again from the „Бисквитки“ link in the footer; the choice is kept in
 * localStorage. Never in the client's portal or links: PostHog does not run there.
 * „Приемам“ and „Отказ“ look the same on purpose: refusing must be as easy as accepting.
 */
export function CookieConsent() {
  const pathname = usePathname();
  const isPrivate = isPrivatePath(pathname);
  // The app asks only when PostHog is on: there is no Google tag there.
  const hidden =
    /^\/(portal|access|api)(\/|$)/.test(pathname) ||
    (isPrivate && !posthogEnabled);
  // undefined until mounted, so the server render and the first client render agree.
  const [consent, setConsent] = useState<Consent | null | undefined>(undefined);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const sync = () => setConsent(readConsent());
    const reopen = () => setReopened(true);
    sync();
    window.addEventListener(CONSENT_CHANGE_EVENT, sync);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, sync);
      window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
    };
  }, []);

  useEffect(() => {
    if (!isPrivate) loadGoogleTag();
  }, [isPrivate]);

  if (hidden || consent === undefined || (consent !== null && !reopened))
    return null;

  const choose = (value: Consent) => {
    saveConsent(value);
    setReopened(false);
  };

  return (
    <div
      role="region"
      aria-label="Бисквитки"
      data-cookie-banner
      className="fixed print:hidden inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[70] border border-ink bg-card p-4 text-ink shadow-[6px_6px_0_var(--ink)] sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-[28rem] sm:-translate-x-1/2"
    >
      <p className="text-sm leading-6">
        Използваме бисквитки, за да видим как се ползват сайтът и приложението и
        кои реклами работят.{" "}
        <Link
          href="/privacy#cookies"
          className="font-semibold underline underline-offset-4 hover:text-blue"
        >
          Научи повече
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(
          [
            ["granted", "Приемам"],
            ["denied", "Отказ"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            className="h-10 border border-ink bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-blue hover:border-blue focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-blue/40"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The footer's „Бисквитки“ link: opens the banner again. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openConsentSettings} className={className}>
      Бисквитки
    </button>
  );
}
