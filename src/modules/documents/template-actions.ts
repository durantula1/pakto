"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  cleanName,
  storeGeneratedDocument,
} from "@/modules/documents/operations";
import {
  documentTemplates,
  loadCaseFacts,
  renderTemplate,
  type TemplateId,
} from "@/modules/documents/templates";

export type TemplateResult = { error?: string; folder?: string; name?: string };

/** "Създай документ": a Word draft from the case's data, saved into its folder in "Файлове". */
export async function createDocumentFromTemplateAction(input: {
  projectId: string;
  template: string;
}): Promise<TemplateResult> {
  try {
    const data = z
      .object({
        projectId: z.uuid(),
        template: z.enum(
          documentTemplates.map((item) => item.id) as [
            TemplateId,
            ...TemplateId[],
          ],
          "Избери документ.",
        ),
      })
      .parse(input);
    const context = await requireTenantContext();
    if (context.features.vertical !== "legal")
      return { error: "Шаблоните са за кантори." };
    await requireProjectCapability(context, data.projectId, "draft");
    const facts = await loadCaseFacts(
      context.organizationId,
      data.projectId,
      context.userId,
    );
    if (!facts) return { error: "Делото не е намерено." };
    const template = documentTemplates.find(
      (item) => item.id === data.template,
    )!;
    const bytes = await renderTemplate(template.id, facts);
    const name =
      cleanName(`${template.label} - ${facts.caseName}`).slice(0, 190) +
      ".docx";
    await storeGeneratedDocument({
      organizationId: context.organizationId,
      projectId: data.projectId,
      folder: template.folder,
      name,
      bytes,
      userId: context.userId,
    });
    revalidatePath(`/app/projects/${data.projectId}`);
    return { folder: template.folder, name };
  } catch (cause) {
    console.error("[document-template]", cause);
    return {
      error:
        cause instanceof Error && /[а-я]/i.test(cause.message)
          ? cause.message
          : "Документът не беше създаден.",
    };
  }
}
