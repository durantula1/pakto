import "server-only";

import { after } from "next/server";

import {
  POSTHOG_HOST,
  POSTHOG_KEY,
  posthogEnabled,
} from "@/lib/analytics/posthog";

/** Funnel steps of a company (distinct id = organization id, the same id the app identifies with). */
type CompanyEvent = "organization_created" | "project_created" | "offer_sent";

/** What a client does in the portal. No names, emails, amounts or texts: only ids and kinds. */
type PortalEvent =
  | "portal_opened"
  | "offer_viewed"
  | "offer_approved"
  | "offer_changes_requested"
  | "offer_declined"
  | "payment_claimed";

type Properties = Record<string, string | number | boolean | null>;

async function send(event: string, distinctId: string, properties: Properties) {
  try {
    const response = await fetch(`${POSTHOG_HOST}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: POSTHOG_KEY,
        event,
        distinct_id: distinctId,
        properties: { ...properties, $lib: "pakto-server" },
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) console.error("[posthog]", event, response.status);
  } catch (cause) {
    console.error(
      "[posthog]",
      event,
      cause instanceof Error ? cause.message : "send",
    );
  }
}

/**
 * Sends after the response, so a slow or unreachable PostHog never delays the user. Call it during a
 * request (Server Action, route handler or page render). Does nothing without a key.
 */
function capture(event: string, distinctId: string, properties: Properties) {
  if (!posthogEnabled) return;
  try {
    after(() => send(event, distinctId, properties));
  } catch {
    // Outside a request scope (a script or a job): send now and do not wait.
    void send(event, distinctId, properties);
  }
}

export function captureCompanyEvent(
  event: CompanyEvent,
  organizationId: string,
  properties: Properties = {},
) {
  capture(event, organizationId, {
    ...properties,
    organization_id: organizationId,
  });
}

/**
 * One anonymous id per project (no person profile), so a funnel "opened → viewed → approved" counts
 * projects, and the organization id lets it be split by company.
 */
export function capturePortalEvent(
  event: PortalEvent,
  input: { organizationId: string; projectId: string } & Properties,
) {
  const { organizationId, projectId, ...rest } = input;
  capture(event, `project:${projectId}`, {
    ...rest,
    organization_id: organizationId,
    project_id: projectId,
    $process_person_profile: false,
  });
}
