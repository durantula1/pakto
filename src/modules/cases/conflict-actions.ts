"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db";
import { clients } from "@/db/schema";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { isValidEik, normalizeEik } from "@/lib/eik";
import { findConflicts, type Conflict } from "@/modules/cases/conflicts";

/** While a lawyer types a client or a party: who the firm already knows by that name or ЕИК. */
export async function checkConflictsAction(input: {
  as: "client" | "party";
  name: string;
  eik: string;
  clientId?: string;
  projectId?: string;
}): Promise<Conflict[]> {
  const parsed = z
    .object({
      as: z.enum(["client", "party"]),
      name: z.string().trim().max(300),
      eik: z.string().trim().max(20),
      clientId: z.uuid().optional(),
      projectId: z.uuid().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return [];
  const context = await requireTenantContext();
  if (
    context.features.vertical !== "legal" ||
    !(can(context, "projects.create") || can(context, "documents.send"))
  )
    return [];
  const { as, name, clientId, projectId } = parsed.data;
  let eik = isValidEik(parsed.data.eik) ? normalizeEik(parsed.data.eik) : null;
  if (clientId) {
    const [client] = await getDatabase()
      .select({ eik: clients.eik })
      .from(clients)
      .where(
        and(
          eq(clients.id, clientId),
          eq(clients.organizationId, context.organizationId),
        ),
      )
      .limit(1);
    eik = client?.eik ?? null;
  }
  return findConflicts(context, { as, name, eik, projectId });
}
