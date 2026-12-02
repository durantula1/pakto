"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { projectDocuments } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { removeFiles } from "@/lib/storage";
import { DOCUMENT_BUCKET } from "@/modules/documents/config";
import { cleanFolder, cleanName, issueDocumentTicket, recordDocument } from "@/modules/documents/operations";
import { getDocumentAccess } from "@/modules/documents/queries";

export type TicketResult = { error?: string; ticket?: string };

/** Asks for permission to upload one file to a case; the browser then sends it to /api/uploads. */
export async function requestDocumentUploadAction(input: { projectId: string; name: string; size: number }): Promise<TicketResult> {
  try {
    const data = z.object({ projectId: z.uuid(), name: z.string().min(1).max(200), size: z.number().int() }).parse(input);
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "draft");
    return { ticket: await issueDocumentTicket({ organizationId: context.organizationId, projectId: data.projectId, name: data.name, size: data.size }) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Качването не започна." };
  }
}

export async function confirmDocumentUploadAction(input: { projectId: string; ticket: string; folder: string; name: string; clientVisible: boolean }): Promise<ActionResult> {
  return attempt(async () => {
    const data = z.object({ projectId: z.uuid(), ticket: z.string().max(2000), folder: z.string().max(200), name: z.string().min(1).max(200), clientVisible: z.boolean() }).parse(input);
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "draft");
    await recordDocument({ organizationId: context.organizationId, projectId: data.projectId, ticket: data.ticket, folder: data.folder, name: data.name, userId: context.userId, clientVisible: data.clientVisible });
    revalidatePath(`/app/projects/${data.projectId}`);
  }, "Файлът не беше записан.");
}

async function ownDocument(documentId: string) {
  const context = await requireTenantContext();
  const document = await getDocumentAccess(documentId);
  if (!document || document.organizationId !== context.organizationId) throw new Error("Файлът не е намерен.");
  await requireProjectCapability(context, document.projectId, "draft");
  return { context, document };
}

/** Shows or hides a file (all its versions) in the client portal. */
export async function setDocumentVisibilityAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const data = z.object({ documentId: z.uuid(), visible: z.enum(["on", "off"]) }).parse(Object.fromEntries(formData));
    const { context, document } = await ownDocument(data.documentId);
    await getDatabase().update(projectDocuments).set({ clientVisible: data.visible === "on" })
      .where(and(eq(projectDocuments.organizationId, context.organizationId), eq(projectDocuments.projectId, document.projectId), eq(projectDocuments.folder, document.folder), eq(projectDocuments.name, document.name)));
    revalidatePath(`/app/projects/${document.projectId}`);
  }, "Не беше запазено.");
}

/** Moves a file and its history to another folder, or renames it. */
export async function moveDocumentAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const data = z.object({ documentId: z.uuid(), folder: z.string().max(200), name: z.string().trim().min(1, "Въведи име.").max(200) }).parse(Object.fromEntries(formData));
    const { context, document } = await ownDocument(data.documentId);
    const folder = cleanFolder(data.folder);
    const name = cleanName(data.name);
    const db = getDatabase();
    const [clash] = await db.select({ id: projectDocuments.id }).from(projectDocuments)
      .where(and(eq(projectDocuments.projectId, document.projectId), eq(projectDocuments.folder, folder), eq(projectDocuments.name, name), isNull(projectDocuments.deletedAt), eq(projectDocuments.isLatest, true)))
      .limit(1);
    if (clash && clash.id !== document.id) throw new Error("В тази папка вече има файл с това име.");
    await db.update(projectDocuments).set({ folder, name })
      .where(and(eq(projectDocuments.organizationId, context.organizationId), eq(projectDocuments.projectId, document.projectId), eq(projectDocuments.folder, document.folder), eq(projectDocuments.name, document.name)));
    revalidatePath(`/app/projects/${document.projectId}`);
  }, "Файлът не беше преместен.");
}

/** Deletes a file with all its versions, from the list and from the disk. */
export async function deleteDocumentAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const documentId = z.uuid().parse(formData.get("documentId"));
    const { context, document } = await ownDocument(documentId);
    const db = getDatabase();
    const rows = await db.select({ id: projectDocuments.id, storagePath: projectDocuments.storagePath }).from(projectDocuments)
      .where(and(eq(projectDocuments.projectId, document.projectId), eq(projectDocuments.folder, document.folder), eq(projectDocuments.name, document.name), isNull(projectDocuments.deletedAt)));
    if (!rows.length) return;
    await db.update(projectDocuments).set({ deletedAt: new Date() }).where(and(eq(projectDocuments.organizationId, context.organizationId), inArray(projectDocuments.id, rows.map((row) => row.id))));
    await removeFiles(DOCUMENT_BUCKET, rows.map((row) => row.storagePath)).catch((cause) => console.error("[documents] remove", cause));
    revalidatePath(`/app/projects/${document.projectId}`);
  }, "Файлът не беше изтрит.");
}
