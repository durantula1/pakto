"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { attempt, type ActionResult } from "@/lib/action-result";
import { getPortalSession } from "@/modules/change-portal/session";
import { CLIENT_FOLDER } from "@/modules/documents/config";
import { issueDocumentTicket, recordDocument } from "@/modules/documents/operations";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import { getDatabase } from "@/db";

async function clientSession(projectPublicId: string) {
  const session = await getPortalSession(projectPublicId);
  if (!session || session.portalMode !== "full") throw new Error("Линкът е изтекъл. Отворете го отново от имейла.");
  if (session.projectStatus !== "active") throw new Error("Делото е приключено. Документ не може да се изпрати.");
  return session;
}

/** The client sends a document to the firm from the portal; it lands in the folder "От клиента". */
export async function requestClientUploadAction(input: { projectPublicId: string; name: string; size: number }): Promise<{ error?: string; ticket?: string }> {
  try {
    const data = z.object({ projectPublicId: z.uuid(), name: z.string().min(1).max(200), size: z.number().int() }).parse(input);
    const session = await clientSession(data.projectPublicId);
    return { ticket: await issueDocumentTicket({ organizationId: session.organizationId, projectId: session.projectId, name: data.name, size: data.size }) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Качването не започна." };
  }
}

export async function confirmClientUploadAction(input: { projectPublicId: string; ticket: string; name: string }): Promise<ActionResult> {
  return attempt(async () => {
    const data = z.object({ projectPublicId: z.uuid(), ticket: z.string().max(2000), name: z.string().min(1).max(200) }).parse(input);
    const session = await clientSession(data.projectPublicId);
    await recordDocument({ organizationId: session.organizationId, projectId: session.projectId, ticket: data.ticket, folder: CLIENT_FOLDER, name: data.name, contactId: session.contactId, clientVisible: false });
    await notifyProjectStaff(getDatabase(), {
      organizationId: session.organizationId, projectId: session.projectId, eventType: "client_document_uploaded",
      title: `${session.contactName} изпрати документ`, body: `${data.name} · ${session.projectName}`, href: `/app/projects/${session.projectId}?tab=files`,
    });
    revalidatePath(`/portal/${data.projectPublicId}`);
  }, "Документът не беше изпратен.");
}
