/**
 * PostHog product analytics (EU cloud). Shared by the browser loader and the server events.
 *
 * - Public site and the staff app: pageviews and session recordings, only after „Приемам“ in the
 *   cookie banner. In the app every text and input is masked in the recording.
 * - Client portal and client links: never the browser SDK (their CSP does not allow PostHog either).
 *   Only named server events without personal data (`captureServerEvent`).
 *
 * The project key is public (it ships in the page) and comes from the build environment, so a build
 * without `NEXT_PUBLIC_POSTHOG_KEY` has analytics switched off.
 */
export const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";
export const POSTHOG_HOST = (
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com"
).replace(/\/+$/, "");

export const posthogEnabled = POSTHOG_KEY.length > 0;

/**
 * Pages the browser SDK never tracks: the client's portal and links, API routes, and pages whose
 * address carries a secret token (invites, password reset, dispute links).
 */
export function isUntrackedPath(pathname: string) {
  return /^\/(portal|access|api|join|update-password|forgot-password)(\/|$)/.test(
    pathname,
  );
}

/** Staff pages with company and client data: every text in a recording is masked there. */
export function isMaskedPath(pathname: string) {
  return /^\/(app|onboarding|welcome)(\/|$)/.test(pathname);
}
