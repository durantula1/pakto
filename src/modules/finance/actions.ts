"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { organizations, projects } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import {
  requireOwner,
  requireProjectCapability,
} from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { remindNow } from "@/modules/finance/payment-reminders";
import { loadReceivables } from "@/modules/finance/receivables";

/** Emails the client that one installment (or a law firm's fee) is still unpaid. */
export async function remindPaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({ projectId: z.uuid(), installmentId: z.uuid() })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "payment");
    const rows = await loadReceivables(
      and(
        eq(projects.id, data.projectId),
        eq(projects.organizationId, context.organizationId),
      ),
    );
    const row = rows.find((item) => item.id === data.installmentId);
    if (!row) throw new Error("Вече е платено.");
    if (context.features.vertical === "legal" && !row.known)
      throw new Error("Първо изпрати хонорара на клиента за потвърждение.");
    const error = await remindNow(
      row,
      context.organizationName,
      context.userId,
    );
    if (error) throw new Error(error);
    revalidatePath(`/app/projects/${data.projectId}`);
    revalidatePath("/app/finance/expected");
    revalidatePath("/app/fees");
  }, "Напомнянето не беше изпратено.");
}

/** Days after the due date that an unpaid installment is reminded automatically; 0 turns it off. */
export async function updatePaymentReminderAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const { days } = z
      .object({ days: z.coerce.number().int().min(0).max(30) })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireOwner(context);
    await getDatabase()
      .update(organizations)
      .set({ clientPaymentReminderDays: days, updatedAt: new Date() })
      .where(eq(organizations.id, context.organizationId));
    revalidatePath("/app/settings/organization");
    revalidatePath("/app/finance/expected");
    revalidatePath("/app/fees");
  }, "Не беше запазено.");
}
