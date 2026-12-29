import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";

import { getDatabase } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import type { PushKind } from "@/modules/push/config";
import { vapidKeys } from "@/modules/push/keys";

export type PushMessage = {
  title: string;
  body?: string;
  /** Path inside the app that a tap opens. */
  href: string;
  /** Two messages with the same tag replace each other on the screen. */
  tag?: string;
};

type Target = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sends to the given browsers; the ones that no longer exist (404, 410) are forgotten. Never throws. */
export async function deliverPush(targets: Target[], message: PushMessage) {
  if (!targets.length) return 0;
  const db = getDatabase();
  const vapidDetails = { subject: "mailto:info@pakto.net", ...vapidKeys() };
  const payload = JSON.stringify(message);
  const results = await Promise.all(
    targets.map(async (target) => {
      try {
        await sendNotification(
          {
            endpoint: target.endpoint,
            keys: { p256dh: target.p256dh, auth: target.auth },
          },
          payload,
          { vapidDetails, TTL: 24 * 60 * 60, urgency: "high", timeout: 10_000 },
        );
        return { id: target.id, sent: true, gone: false };
      } catch (cause) {
        const gone =
          cause instanceof WebPushError &&
          (cause.statusCode === 404 || cause.statusCode === 410);
        if (!gone)
          console.error(
            "[push]",
            target.id,
            cause instanceof WebPushError ? cause.statusCode : String(cause),
          );
        return { id: target.id, sent: false, gone };
      }
    }),
  );
  const gone = results.filter((item) => item.gone).map((item) => item.id);
  const sent = results.filter((item) => item.sent).map((item) => item.id);
  if (gone.length)
    await db
      .delete(pushSubscriptions)
      .where(inArray(pushSubscriptions.id, gone));
  if (sent.length)
    await db
      .update(pushSubscriptions)
      .set({ lastSentAt: new Date() })
      .where(inArray(pushSubscriptions.id, sent));
  return sent.length;
}

/** To every phone and computer of these people that asked for this kind. */
export async function pushToUsers(
  userIds: string[],
  kind: PushKind,
  message: PushMessage,
) {
  if (!userIds.length) return 0;
  const targets = await getDatabase()
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .where(
      and(
        inArray(pushSubscriptions.userId, [...new Set(userIds)]),
        sql`${kind} = any(${pushSubscriptions.kinds})`,
      ),
    );
  return deliverPush(targets, message);
}

/** Signed out everywhere or a new password: no device keeps getting messages. The next visit adds it again. */
export async function forgetPushDevices(userId: string) {
  await getDatabase()
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
}
