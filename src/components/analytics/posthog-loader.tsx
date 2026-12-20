"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { CONSENT_CHANGE_EVENT, readConsent } from "@/lib/analytics/google-ads";
import { isUntrackedPath, posthogEnabled } from "@/lib/analytics/posthog";
import {
  analyticsPathChanged,
  identifyOrganization,
  startAnalytics,
  stopAnalytics,
} from "@/lib/analytics/posthog-client";

/**
 * Root layout: starts PostHog after „Приемам“ in the cookie banner, on every page except the client's
 * portal and token links. Without a choice, or after „Отказ“, nothing loads and nothing is sent.
 */
export function PosthogLoader() {
  const pathname = usePathname();
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    if (!posthogEnabled) return;
    const sync = () => {
      const consent = readConsent();
      setGranted(consent === "granted");
      if (consent === "denied") stopAnalytics();
    };
    sync();
    window.addEventListener(CONSENT_CHANGE_EVENT, sync);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!granted) return;
    if (!isUntrackedPath(pathname)) startAnalytics();
    analyticsPathChanged(pathname);
  }, [granted, pathname]);

  return null;
}

/** App layout: ties the browser's events to the company (organization id only, no names or emails). */
export function AnalyticsIdentity({
  organizationId,
  vertical,
}: {
  organizationId: string;
  vertical: string;
}) {
  useEffect(() => {
    if (posthogEnabled) identifyOrganization(organizationId, vertical);
  }, [organizationId, vertical]);
  return null;
}
