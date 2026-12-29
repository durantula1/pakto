import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import { clients } from "@/db/schema";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { seesClients } from "@/modules/clients/access";

/** Names to offer while a client is typed; none for a member who may not see the client list. */
export async function listClientNames(context: TenantContext) {
  if (!seesClients(context)) return [];
  const rows = await getDatabase()
    .select({ name: clients.name })
    .from(clients)
    .where(
      and(
        eq(clients.organizationId, context.organizationId),
        isNull(clients.mergedIntoId),
        isNull(clients.archivedAt),
      ),
    )
    .orderBy(asc(clients.name))
    .limit(2000);
  return rows.map((row) => row.name);
}
