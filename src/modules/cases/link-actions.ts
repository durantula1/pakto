"use server";

import { revalidatePath } from "next/cache";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { caseLinks } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { listLinkableCases } from "@/modules/cases/link-queries";
import { insertCaseLink } from "@/modules/cases/links";

const roles = ["lower", "higher", "main", "private_appeal", "other"] as const;

export async function linkCaseAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: z.uuid(),
        otherProjectId: z.uuid("Избери дело."),
        role: z.enum(roles, "Избери каква е връзката."),
        appealedAct: z
          .string()
          .trim()
          .max(200)
          .optional()
          .transform((value) => value || null),
      })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "manage");
    await requireProjectCapability(context, data.otherProjectId, "view");
    await insertCaseLink({
      organizationId: context.organizationId,
      userId: context.userId,
      ...data,
    });
    revalidatePath(`/app/projects/${data.projectId}`);
    revalidatePath(`/app/projects/${data.otherProjectId}`);
  }, "Делата не бяха свързани.");
}

export async function unlinkCaseAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({ linkId: z.uuid(), projectId: z.uuid() })
      .parse(Object.fromEntries(formData));
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "manage");
    const [removed] = await getDatabase()
      .delete(caseLinks)
      .where(
        and(
          eq(caseLinks.id, data.linkId),
          eq(caseLinks.organizationId, context.organizationId),
          or(
            eq(caseLinks.projectId, data.projectId),
            eq(caseLinks.relatedProjectId, data.projectId),
          ),
        ),
      )
      .returning({
        projectId: caseLinks.projectId,
        relatedProjectId: caseLinks.relatedProjectId,
      });
    if (!removed) throw new Error("Връзката не е намерена.");
    revalidatePath(`/app/projects/${removed.projectId}`);
    revalidatePath(`/app/projects/${removed.relatedProjectId}`);
  }, "Връзката не беше премахната.");
}

/** For the new-case form, which opens in a side panel without the list preloaded. */
export async function loadLinkableCasesAction() {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal") return [];
  return listLinkableCases(context);
}
