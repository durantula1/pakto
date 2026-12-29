import "server-only";

import { createECDH, hkdfSync } from "node:crypto";

let cached: { publicKey: string; privateKey: string } | null = null;

/**
 * The VAPID key pair that signs our web push messages, derived from PORTAL_LINK_SECRET so the server needs
 * no extra setting. If that secret changes, browsers subscribe again on the next visit (push/browser.ts).
 */
export function vapidKeys() {
  if (cached) return cached;
  const secret = process.env.PORTAL_LINK_SECRET;
  if (!secret) throw new Error("Липсва PORTAL_LINK_SECRET.");
  // Almost every 32 bytes are a valid P-256 key; the counter covers the few that are not.
  for (let attempt = 0; ; attempt++) {
    const bytes = Buffer.from(
      hkdfSync("sha256", secret, "pakto", `web-push-vapid-${attempt}`, 32),
    );
    try {
      const curve = createECDH("prime256v1");
      curve.setPrivateKey(bytes);
      cached = {
        publicKey: curve.getPublicKey().toString("base64url"),
        privateKey: bytes.toString("base64url"),
      };
      return cached;
    } catch (cause) {
      if (attempt > 8) throw cause;
    }
  }
}
