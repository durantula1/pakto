"use server";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db";
import { appOpens } from "@/db/schema";
import { requireTenantContext } from "@/lib/authz/tenant-context";

/** The person and the company come from the session; the phone only says what kind it is. */
export async function recordAppOpenAction(input: "iphone" | "android") {
  const platform = z.enum(appOpens.platform.enumValues).parse(input);
  const context = await requireTenantContext();
  await getDatabase()
    .insert(appOpens)
    .values({
      organizationId: context.organizationId,
      userId: context.userId,
      platform,
    })
    .onConflictDoUpdate({
      target: [appOpens.organizationId, appOpens.userId, appOpens.platform],
      set: { lastSeenAt: sql`now()` },
    });
}
