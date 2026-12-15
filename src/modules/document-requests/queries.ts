import "server-only";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  documentRequests,
  portalGrants,
  projectContacts,
  projectDocuments,
  type DocumentRequestStatus,
} from "@/db/schema";

export type DocumentRequestView = {
  id: string;
  title: string;
  note: string | null;
  dueOn: string | null;
  status: DocumentRequestStatus;
  returnReason: string | null;
  documentId: string | null;
  documentName: string | null;
  createdAt: Date;
  receivedAt: Date | null;
};

/** The requests of one case, oldest first; cancelled ones only for the firm. */
export async function listDocumentRequests(
  organizationId: string,
  projectId: string,
  { forClient = false } = {},
): Promise<DocumentRequestView[]> {
  return getDatabase()
    .select({
      id: documentRequests.id,
      title: documentRequests.title,
      note: documentRequests.note,
      dueOn: documentRequests.dueOn,
      status: documentRequests.status,
      returnReason: documentRequests.returnReason,
      documentId: documentRequests.documentId,
      documentName: projectDocuments.name,
      createdAt: documentRequests.createdAt,
      receivedAt: documentRequests.receivedAt,
    })
    .from(documentRequests)
    .leftJoin(
      projectDocuments,
      eq(projectDocuments.id, documentRequests.documentId),
    )
    .where(
      and(
        eq(documentRequests.organizationId, organizationId),
        eq(documentRequests.projectId, projectId),
        forClient
          ? inArray(documentRequests.status, ["open", "received", "accepted"])
          : undefined,
      ),
    )
    .orderBy(asc(documentRequests.createdAt));
}

/** The client can be emailed about a request only once they have a personal link to the portal. */
export async function hasClientLink(projectId: string) {
  const [grant] = await getDatabase()
    .select({ id: portalGrants.id })
    .from(portalGrants)
    .innerJoin(
      projectContacts,
      eq(projectContacts.id, portalGrants.projectContactId),
    )
    .where(
      and(
        eq(portalGrants.projectId, projectId),
        eq(projectContacts.isPrimary, true),
        isNull(projectContacts.removedAt),
        isNull(portalGrants.revokedAt),
        isNull(portalGrants.expiresAt),
      ),
    )
    .limit(1);
  return Boolean(grant);
}
