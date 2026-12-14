"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { caseParties } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { isValidEik, normalizeEik } from "@/lib/eik";
import { watchCompany } from "@/modules/registry/watch";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || null);

const partySchema = z.object({
  projectId: z.uuid(),
  role: z.enum(["opponent", "third_party", "other"], "Избери ролята."),
  name: z.string().trim().min(1, "Въведи име.").max(300),
  eik: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? normalizeEik(value) : null))
    .refine(
      (value) => value === null || isValidEik(value),
      "Този ЕИК не е валиден. Провери цифрите.",
    ),
  address: optional(500),
  notes: optional(1000),
});

async function access(projectId: string) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Страните са само за кантори.");
  await requireProjectCapability(context, projectId, "manage");
  return context;
}

export async function saveCasePartyAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = partySchema
      .extend({ partyId: z.union([z.literal(""), z.uuid()]).optional() })
      .parse(Object.fromEntries(formData));
    const context = await access(data.projectId);
    const values = {
      role: data.role,
      name: data.name,
      eik: data.eik,
      address: data.address,
      notes: data.notes,
    };
    const db = getDatabase();
    if (data.partyId) {
      const [updated] = await db
        .update(caseParties)
        .set(values)
        .where(
          and(
            eq(caseParties.id, data.partyId),
            eq(caseParties.projectId, data.projectId),
            eq(caseParties.organizationId, context.organizationId),
          ),
        )
        .returning({ id: caseParties.id });
      if (!updated) throw new Error("Страната не е намерена.");
    } else {
      await db.insert(caseParties).values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        createdBy: context.userId,
        ...values,
      });
    }
    if (data.eik) await watchCompany(data.eik);
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Страната не беше записана.");
}

export async function deleteCasePartyAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({ partyId: z.uuid(), projectId: z.uuid() })
      .parse(Object.fromEntries(formData));
    const context = await access(data.projectId);
    const [removed] = await getDatabase()
      .delete(caseParties)
      .where(
        and(
          eq(caseParties.id, data.partyId),
          eq(caseParties.projectId, data.projectId),
          eq(caseParties.organizationId, context.organizationId),
        ),
      )
      .returning({ id: caseParties.id });
    if (!removed) throw new Error("Страната не е намерена.");
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Страната не беше махната.");
}
