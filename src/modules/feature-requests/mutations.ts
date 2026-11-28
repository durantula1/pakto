import "server-only";

import { and, eq } from "drizzle-orm";

import { getDatabase } from "@/db";
import { featureRequests } from "@/db/schema";
import type { TenantContext } from "@/lib/authz/tenant-context";

/** Opening a request clears its blue dot for the whole company. */
export async function markRequestSeen(
  context: TenantContext,
  requestId: string,
) {
  await getDatabase()
    .update(featureRequests)
    .set({ seenAt: new Date() })
    .where(
      and(
        eq(featureRequests.id, requestId),
        eq(featureRequests.organizationId, context.organizationId),
      ),
    );
}
