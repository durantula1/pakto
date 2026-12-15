"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { attempt, type ActionResult } from "@/lib/action-result";
import { getPortalSession } from "@/modules/change-portal/session";
import { CLIENT_FOLDER } from "@/modules/documents/config";
import {
  issueDocumentTicket,
  recordDocument,
} from "@/modules/documents/operations";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import { and, eq, inArray } from "drizzle-orm";

import { getDatabase } from "@/db";
import { documentRequests } from "@/db/schema";

async function clientSession(projectPublicId: string) {
  const session = await getPortalSession(projectPublicId);
  if (!session || session.portalMode !== "full")
    throw new Error("Линкът е изтекъл. Отворете го отново от имейла.");
  if (session.projectStatus !== "active")
    throw new Error("Делото е приключено. Документ не може да се изпрати.");
  return session;
}

/** The client sends a document to the firm from the portal; it lands in the folder "От клиента". */
export async function requestClientUploadAction(input: {
  projectPublicId: string;
  name: string;
  size: number;
}): Promise<{ error?: string; ticket?: string }> {
  try {
    const data = z
      .object({
        projectPublicId: z.uuid(),
        name: z.string().min(1).max(200),
        size: z.number().int(),
      })
      .parse(input);
    const session = await clientSession(data.projectPublicId);
    return {
      ticket: await issueDocumentTicket({
        organizationId: session.organizationId,
        projectId: session.projectId,
        name: data.name,
        size: data.size,
      }),
    };
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : "Качването не започна.",
    };
  }
}

/** With `requestId` the upload answers "Поискан документ": the request waits for the lawyer to accept it. */
export async function confirmClientUploadAction(input: {
  projectPublicId: string;
  ticket: string;
  name: string;
  requestId?: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectPublicId: z.uuid(),
        ticket: z.string().max(2000),
        name: z.string().min(1).max(200),
        requestId: z.uuid().optional(),
      })
      .parse(input);
    const session = await clientSession(data.projectPublicId);
    const db = getDatabase();
    const [request] = data.requestId
      ? await db
          .select({ id: documentRequests.id, title: documentRequests.title })
          .from(documentRequests)
          .where(
            and(
              eq(documentRequests.id, data.requestId),
              eq(documentRequests.projectId, session.projectId),
              eq(documentRequests.organizationId, session.organizationId),
              inArray(documentRequests.status, ["open", "received"]),
            ),
          )
          .limit(1)
      : [];
    if (data.requestId && !request)
      throw new Error("Този документ вече не се търси.");
    const document = await recordDocument({
      organizationId: session.organizationId,
      projectId: session.projectId,
      ticket: data.ticket,
      folder: CLIENT_FOLDER,
      name: data.name,
      contactId: session.contactId,
      clientVisible: false,
    });
    if (request) {
      await db
        .update(documentRequests)
        .set({
          status: "received",
          documentId: document.id,
          receivedAt: new Date(),
          returnReason: null,
          updatedAt: new Date(),
        })
        .where(eq(documentRequests.id, request.id));
    }
    await notifyProjectStaff(db, {
      organizationId: session.organizationId,
      projectId: session.projectId,
      eventType: "client_document_uploaded",
      title: request
        ? `${session.contactName} изпрати „${request.title}“`
        : `${session.contactName} изпрати документ`,
      body: `${data.name} · ${session.projectName}${request ? " · провери и приеми" : ""}`,
      href: `/app/projects/${session.projectId}?tab=${request ? "case" : "files"}`,
    });
    revalidatePath(`/portal/${data.projectPublicId}`);
  }, "Документът не беше изпратен.");
}
