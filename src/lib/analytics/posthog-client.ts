import type { PostHog } from "posthog-js";

import {
  POSTHOG_KEY,
  isMaskedPath,
  isUntrackedPath,
  posthogEnabled,
} from "@/lib/analytics/posthog";

/**
 * The browser side of PostHog. posthog-js is imported only after the visitor accepted cookies, and
 * then when the browser is idle, so it adds nothing to the first load or to Lighthouse.
 */
let instance: PostHog | null = null;
let loading: Promise<PostHog | null> | null = null;
let identity: { organizationId: string; vertical: string } | null = null;
let recordingPaused = false;

/** Inside the app shell or on a staff page, every text is replaced by asterisks in the recording. */
function maskText(text: string, element?: HTMLElement | null) {
  const masked =
    isMaskedPath(location.pathname) || !!element?.closest?.("[data-ph-mask]");
  return masked ? text.replace(/\S/g, "*") : text;
}

/** Keeps campaign parameters in addresses and drops everything else (tokens, search terms, ids). */
function cleanUrl(value: unknown) {
  if (typeof value !== "string" || !value.includes("?")) return value;
  try {
    const url = new URL(value);
    for (const key of [...url.searchParams.keys()])
      if (!key.startsWith("utm_")) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return value.split("?")[0];
  }
}

function applyPath(posthog: PostHog, pathname: string) {
  const masked = isMaskedPath(pathname);
  // Autocapture keeps the clicked element's text; in the app that can be a client's name.
  posthog.set_config({
    mask_all_text: masked,
    mask_all_element_attributes: masked,
  });
  if (isUntrackedPath(pathname)) {
    if (posthog.sessionRecordingStarted()) {
      posthog.stopSessionRecording();
      recordingPaused = true;
    }
  } else if (recordingPaused) {
    recordingPaused = false;
    posthog.startSessionRecording();
  }
}

function applyIdentity(posthog: PostHog) {
  if (!identity) return;
  // One person per company: no emails or names, only the organization id (the server events use it too).
  if (posthog.get_distinct_id() !== identity.organizationId)
    posthog.identify(identity.organizationId, { vertical: identity.vertical });
}

async function load(): Promise<PostHog | null> {
  const { default: posthog } = await import("posthog-js");
  posthog.init(POSTHOG_KEY, {
    // Relayed by src/app/lumen/[...path]/route.ts: blockers drop *.posthog.com and common paths like /ingest.
    api_host: "/lumen",
    ui_host: "https://eu.posthog.com",
    defaults: "2026-01-30",
    person_profiles: "identified_only",
    disable_surveys: true,
    enable_recording_console_log: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      maskTextFn: maskText,
      recordHeaders: false,
      recordBody: false,
    },
    before_send: (event) => {
      if (!event) return null;
      if (isUntrackedPath(location.pathname)) return null;
      const properties = event.properties;
      if (properties) {
        for (const key of ["$current_url", "$referrer", "$initial_referrer"])
          if (key in properties) properties[key] = cleanUrl(properties[key]);
      }
      return event;
    },
    // `loaded` hands over a narrower type of this same object, so the module instance is used.
    loaded: () => {
      // A „Отказ“ from an earlier visit is stored by PostHog; this load means the visitor accepted since.
      if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
      applyPath(posthog, location.pathname);
      applyIdentity(posthog);
    },
  });
  instance = posthog;
  return posthog;
}

function whenIdle(run: () => void) {
  if ("requestIdleCallback" in window)
    window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}

/** Starts PostHog (once). Call only after consent and on a tracked page. */
export function startAnalytics() {
  if (!posthogEnabled || loading) return;
  if (instance) {
    // Back from „Отказ“ to „Приемам“ without a reload.
    if (instance.has_opted_out_capturing()) instance.opt_in_capturing();
    return;
  }
  loading = new Promise((resolve) => {
    whenIdle(() => {
      load()
        .then(resolve)
        .catch((cause) => {
          console.error("[posthog]", cause);
          resolve(null);
        });
    });
  });
  void loading.finally(() => {
    loading = null;
  });
}

/** „Отказ“ after an earlier „Приемам“: stop sending and forget the ids on this device. */
export function stopAnalytics() {
  if (!instance) return;
  instance.stopSessionRecording();
  instance.opt_out_capturing();
  instance.reset();
}

export function analyticsPathChanged(pathname: string) {
  if (instance) applyPath(instance, pathname);
}

/** Called by the app layout; applied as soon as PostHog has loaded. */
export function identifyOrganization(organizationId: string, vertical: string) {
  identity = { organizationId, vertical };
  if (instance) applyIdentity(instance);
}

/** Sign-out: the next person on this browser starts anonymous. */
export function resetAnalytics() {
  identity = null;
  instance?.reset();
}
