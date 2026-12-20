import type { NextRequest } from "next/server";

import { POSTHOG_HOST } from "@/lib/analytics/posthog";

/**
 * Relay for the browser's PostHog requests (api_host "/lumen"), so blockers that drop *.posthog.com
 * do not lose them. A route handler instead of a next.config rewrite: a rewrite drops the trailing
 * slash PostHog's paths need (/e/ became /e and nothing arrived) and forwards every cookie, including
 * the staff session. Only the headers PostHog needs go out.
 */
const ASSETS_HOST = "https://eu-assets.i.posthog.com";
const REQUEST_HEADERS = [
  "content-type",
  "content-encoding",
  "accept",
  "accept-language",
  "user-agent",
];
const RESPONSE_HEADERS = ["content-type", "cache-control"];

async function relay(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/^\/lumen/, "");
  const host = /^\/(static|array)\//.test(path) ? ASSETS_HOST : POSTHOG_HOST;
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  try {
    const upstream = await fetch(`${host}${path}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    // fetch already decoded the body, so content-encoding and content-length are not passed on.
    const out = new Headers();
    for (const name of RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: out,
    });
  } catch (cause) {
    console.error(
      "[posthog-relay]",
      path,
      cause instanceof Error ? cause.message : "fetch",
    );
    return new Response(null, { status: 502 });
  }
}

export { relay as GET, relay as POST };
