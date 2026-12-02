import "server-only";

import { randomUUID } from "node:crypto";

import { and, desc, eq, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import { projectDocuments, timelineEvents } from "@/db/schema";
import { createUploadTicket, readFile, readUploadTicket } from "@/lib/storage";
import { DOCUMENT_BUCKET, DOCUMENT_MAX_BYTES, ORGANIZATION_QUOTA_BYTES, documentTypes, extensionOf, formatBytes } from "@/modules/documents/config";
import { organizationStorageUsed } from "@/modules/documents/queries";

export function cleanFolder(value: string) {
  return value.replace(/[\\/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function cleanName(value: string) {
  return value.replace(/[\\/\u0000-\u001f]+/g, "_").trim().slice(0, 200);
}

/** Step 1: a signed ticket to upload one file into the case's folder on disk. */
export async function issueDocumentTicket(input: { organizationId: string; projectId: string; name: string; size: number }) {
  const extension = extensionOf(input.name);
  if (!documentTypes[extension]) throw new Error("Този вид файл не се приема. PDF, снимки, Word, Excel, имейли и ZIP са наред.");
  if (input.size <= 0) throw new Error("Файлът е празен.");
  if (input.size > DOCUMENT_MAX_BYTES) throw new Error(`Файлът е над ${formatBytes(DOCUMENT_MAX_BYTES)}. Раздели го или го намали.`);
  const used = await organizationStorageUsed(input.organizationId);
  if (used + input.size > ORGANIZATION_QUOTA_BYTES) throw new Error(`Хранилището на фирмата е пълно (${formatBytes(ORGANIZATION_QUOTA_BYTES)}). Изтрий стари файлове или пиши ни.`);
  const path = `${input.organizationId}/${input.projectId}/${randomUUID()}.${extension}`;
  return createUploadTicket({ bucket: DOCUMENT_BUCKET, path, maxBytes: input.size });
}

/**
 * Step 2: records the uploaded file. A file with the same name in the same folder becomes its next
 * version; the old one stays in the history.
 */
export async function recordDocument(input: {
  organizationId: string; projectId: string; ticket: string; folder: string; name: string;
  userId?: string | null; contactId?: string | null; clientVisible: boolean;
}) {
  const ticket = readUploadTicket(input.ticket);
  if (!ticket || ticket.bucket !== DOCUMENT_BUCKET || !ticket.path.startsWith(`${input.organizationId}/${input.projectId}/`)) {
    throw new Error("Качването е изтекло. Опитай отново.");
  }
  const bytes = await readFile(DOCUMENT_BUCKET, ticket.path);
  if (!bytes?.byteLength) throw new Error("Файлът не пристигна. Опитай отново.");
  const name = cleanName(input.name);
  const extension = extensionOf(name);
  const mimeType = documentTypes[extension] ?? documentTypes[extensionOf(ticket.path)] ?? "application/octet-stream";
  const folder = cleanFolder(input.folder);
  const db = getDatabase();
  return db.transaction(async (tx) => {
    const [previous] = await tx.select({ id: projectDocuments.id, version: projectDocuments.version, clientVisible: projectDocuments.clientVisible })
      .from(projectDocuments)
      .where(and(eq(projectDocuments.projectId, input.projectId), eq(projectDocuments.folder, folder), eq(projectDocuments.name, name), eq(projectDocuments.isLatest, true), isNull(projectDocuments.deletedAt)))
      .orderBy(desc(projectDocuments.version))
      .limit(1);
    if (previous) await tx.update(projectDocuments).set({ isLatest: false }).where(eq(projectDocuments.id, previous.id));
    const [row] = await tx.insert(projectDocuments).values({
      organizationId: input.organizationId, projectId: input.projectId, folder, name, storagePath: ticket.path, mimeType,
      sizeBytes: bytes.byteLength, version: (previous?.version ?? 0) + 1, replacesId: previous?.id ?? null,
      uploadedByUserId: input.userId ?? null, uploadedByContactId: input.contactId ?? null,
      clientVisible: input.clientVisible || (previous?.clientVisible ?? false),
    }).returning({ id: projectDocuments.id, version: projectDocuments.version });
    await tx.insert(timelineEvents).values({
      organizationId: input.organizationId, projectId: input.projectId,
      actorType: input.contactId ? "portal_contact" : "staff", actorId: input.userId ?? input.contactId ?? null,
      eventType: "document_uploaded", visibility: input.contactId || input.clientVisible ? "client" : "internal",
      metadata: { name, folder, version: row!.version },
    });
    return row!;
  });
}
