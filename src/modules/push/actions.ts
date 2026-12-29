"use server";

import { and, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { pushKindIds } from "@/modules/push/config";
import { deliverPush } from "@/modules/push/send";

/** The push services of the browsers; the address comes from the browser, so nothing else is accepted. */
const pushHosts =
  /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const endpoint = z
  .url()
  .max(1000)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" && !url.port && pushHosts.test(url.hostname)
    );
  }, "Този браузър не поддържа известия.");
const MAX_DEVICES = 10;

/** Saves this browser with what it wants to hear about; also moves it to the person who uses it now. */
export async function savePushDeviceAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  kinds: string[];
  device: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        endpoint,
        p256dh: z.string().regex(/^[\w-]{80,100}$/),
        auth: z.string().regex(/^[\w-]{16,40}$/),
        kinds: z.array(z.enum(pushKindIds)).max(10),
        device: z.string().max(60),
      })
      .parse(input);
    const context = await requireTenantContext();
    if (context.features.vertical !== "legal")
      throw new Error("Известията на телефона са за кантори.");
    const db = getDatabase();
    const values = {
      userId: context.userId,
      p256dh: data.p256dh,
      auth: data.auth,
      kinds: data.kinds,
      device: data.device,
    };
    await db
      .insert(pushSubscriptions)
      .values({ ...values, endpoint: data.endpoint })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
    const newest = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, context.userId))
      .orderBy(desc(pushSubscriptions.createdAt))
      .limit(MAX_DEVICES);
    await db.delete(pushSubscriptions).where(
      and(
        eq(pushSubscriptions.userId, context.userId),
        notInArray(
          pushSubscriptions.id,
          newest.map((row) => row.id),
        ),
      ),
    );
  }, "Известията не бяха включени.");
}

export async function removePushDeviceAction(input: {
  endpoint: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const context = await requireTenantContext();
    await getDatabase()
      .delete(pushSubscriptions)
      .where(
        and(
          eq(
            pushSubscriptions.endpoint,
            z.string().max(1000).parse(input.endpoint),
          ),
          eq(pushSubscriptions.userId, context.userId),
        ),
      );
  }, "Известията не бяха спрени.");
}

/** "Изпрати пробно": to this browser only. */
export async function testPushAction(input: {
  endpoint: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const context = await requireTenantContext();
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
          eq(
            pushSubscriptions.endpoint,
            z.string().max(1000).parse(input.endpoint),
          ),
          eq(pushSubscriptions.userId, context.userId),
        ),
      );
    const sent = await deliverPush(targets, {
      title: "Известията работят",
      body: "Така ще изглеждат известията от Pakto.",
      href: "/app",
      tag: "test",
    });
    if (!sent)
      throw new Error(
        "Известието не беше изпратено. Спри известията и ги включи отново.",
      );
  }, "Известието не беше изпратено.");
}
