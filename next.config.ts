import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server.js with only the files it needs: the Docker image copies .next/standalone.
  output: "standalone",
  // No "X-Powered-By: Next.js" in the responses.
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    authInterrupts: true,
    // Hover upgrades a partial prefetch to the full dynamic payload, so the click paints from cache.
    dynamicOnHover: true,
    // No inlineCss: it put the 210 KB stylesheet into the HTML three times (the <style> plus two copies in
    // the RSC payload), 822 KB of HTML for the landing page. As a cached <link> the page is 180 KB and
    // Lighthouse mobile goes from 71-78 to 85-91 (TBT 300-480 ms → 90-150 ms, FCP 1.7 s → 1.4 s).
    // "Връзка с нас" sends up to 10 MB of screenshots in one action (plus multipart overhead);
    // the proxy buffers the same body, so both limits move together.
    serverActions: { bodySizeLimit: "12mb" },
    proxyClientMaxBodySize: "12mb",
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  outputFileTracingIncludes: {
    "/api/changes/[changeOrderId]/pdf": ["./src/modules/pdf/fonts/*.ttf"],
    "/api/organization/demo-offer": ["./src/modules/pdf/fonts/*.ttf"],
  },
  async redirects() {
    return [
      {
        source: "/app/changes/new",
        destination: "/app/offers/changes/new",
        permanent: true,
      },
      {
        source: "/app/changes/:id",
        destination: "/app/offers/:id",
        permanent: true,
      },
      { source: "/app/changes", destination: "/app/offers", permanent: true },
    ];
  },
  async headers() {
    // Everything is 'self', except the Google Ads tag on public pages (Consent Mode,
    // src/lib/analytics/google-ads.ts). Scripts keep 'unsafe-inline' for Next's inline bootstrap (nonces would
    // make every page dynamic); the policy still stops other outside scripts, plugins, <base> tricks, forms
    // posting elsewhere and requests to other hosts. blob:/data: are image previews and fonts.
    // /welcome is allowed too: a new account's one conversion is sent from there when that carousel is the
    // first signed-in page. The tag is not injected on /welcome otherwise. /app, the portal and /access stay closed.
    const contentSecurityPolicy = (googleAds: boolean) => {
      const google = (hosts: string) => (googleAds ? ` ${hosts}` : "");
      return [
        "default-src 'self'",
        `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}${google("https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com")}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: blob:${google("https://www.googletagmanager.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.googleadservices.com https://pagead2.googlesyndication.com https://www.google.com https://www.google.bg")}`,
        "font-src 'self' data:",
        "media-src 'self'",
        `connect-src 'self'${google("https://www.googletagmanager.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.googleadservices.com https://pagead2.googlesyndication.com https://www.google.com https://www.google.bg")}`,
        ...(googleAds
          ? [
              "frame-src https://www.googletagmanager.com https://td.doubleclick.net https://bid.g.doubleclick.net",
            ]
          : []),
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; ");
    };
    // Every page: no framing by other sites (clickjacking), no MIME sniffing, no full URLs to other
    // sites. HSTS is set by Caddy on the VPS (deploy/Caddyfile), where https ends.
    const siteHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];
    // Later entries win for the same header, so the portal keeps its stricter values.
    const portalHeaders = [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
    ];
    return [
      { source: "/:path*", headers: siteHeaders },
      // Pages only: a policy on a PDF response can stop the browser's own PDF viewer.
      {
        source: "/((?!api/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy(true),
          },
        ],
      },
      // The workspace and the client's portal never load the Google tag, so they keep the policy without Google.
      ...["/app", "/app/:path*", "/portal/:path*", "/access/:path*"].map(
        (source) => ({
          source,
          headers: [
            {
              key: "Content-Security-Policy",
              value: contentSecurityPolicy(false),
            },
          ],
        }),
      ),
      // Files shown in the case's preview modal are framed by our own pages.
      {
        source: "/api/documents/:path*",
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
      { source: "/portal/:path*", headers: portalHeaders },
      { source: "/access/:path*", headers: portalHeaders },
    ];
  },
};

export default nextConfig;
