import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  organizations,
  profiles,
  projectContacts,
  projectDocuments,
  projects,
} from "@/db/schema";
import { dateOnly } from "@/lib/dates";
import { PHOTO_FOLDER, photoCaption } from "@/modules/documents/config";

export type ProjectDocument = {
  id: string;
  folder: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  clientVisible: boolean;
  createdAt: Date;
  uploadedBy: string | null;
  fromClient: boolean;
  /** Older versions of the same file, newest first. */
  versions: {
    id: string;
    version: number;
    sizeBytes: number;
    createdAt: Date;
  }[];
};

/** The case's files, latest versions with their history. `clientOnly` is the portal's view. */
export async function listProjectDocuments(
  organizationId: string,
  projectId: string,
  options: { clientOnly?: boolean; contactId?: string } = {},
): Promise<ProjectDocument[]> {
  const rows = await getDatabase()
    .select({
      id: projectDocuments.id,
      folder: projectDocuments.folder,
      name: projectDocuments.name,
      mimeType: projectDocuments.mimeType,
      sizeBytes: projectDocuments.sizeBytes,
      version: projectDocuments.version,
      clientVisible: projectDocuments.clientVisible,
      createdAt: projectDocuments.createdAt,
      isLatest: projectDocuments.isLatest,
      replacesId: projectDocuments.replacesId,
      staffName: profiles.displayName,
      contactName: projectContacts.name,
      contactId: projectDocuments.uploadedByContactId,
    })
    .from(projectDocuments)
    .leftJoin(profiles, eq(profiles.id, projectDocuments.uploadedByUserId))
    .leftJoin(
      projectContacts,
      eq(projectContacts.id, projectDocuments.uploadedByContactId),
    )
    .where(
      and(
        eq(projectDocuments.organizationId, organizationId),
        eq(projectDocuments.projectId, projectId),
        isNull(projectDocuments.deletedAt),
      ),
    )
    .orderBy(
      asc(projectDocuments.folder),
      asc(projectDocuments.name),
      desc(projectDocuments.version),
    );
  const byId = new Map(rows.map((row) => [row.id, row]));
  return (
    rows
      // In the portal a contact sees what the firm shared and only the files they sent themselves.
      .filter(
        (row) =>
          row.isLatest &&
          (!options.clientOnly ||
            row.clientVisible ||
            (row.contactId &&
              (!options.contactId || row.contactId === options.contactId))),
      )
      .map((row) => {
        const versions: ProjectDocument["versions"] = [];
        let previous = row.replacesId ? byId.get(row.replacesId) : undefined;
        while (previous) {
          versions.push({
            id: previous.id,
            version: previous.version,
            sizeBytes: previous.sizeBytes,
            createdAt: previous.createdAt,
          });
          previous = previous.replacesId
            ? byId.get(previous.replacesId)
            : undefined;
        }
        return {
          id: row.id,
          folder: row.folder,
          name: row.name,
          mimeType: row.mimeType,
          sizeBytes: row.sizeBytes,
          version: row.version,
          clientVisible: row.clientVisible,
          createdAt: row.createdAt,
          uploadedBy: row.staffName ?? row.contactName,
          fromClient: Boolean(row.contactId),
          versions: options.clientOnly ? [] : versions,
        };
      })
  );
}

/** Bytes the company keeps, every version counted, deleted files excluded. */
export async function organizationStorageUsed(organizationId: string) {
  const [row] = await getDatabase()
    .select({
      used: sql<string>`coalesce(sum(${projectDocuments.sizeBytes}), 0)`,
    })
    .from(projectDocuments)
    .where(
      and(
        eq(projectDocuments.organizationId, organizationId),
        isNull(projectDocuments.deletedAt),
      ),
    );
  return Number(row?.used ?? 0);
}

export async function getDocumentAccess(documentId: string) {
  const [row] = await getDatabase()
    .select({
      id: projectDocuments.id,
      organizationId: projectDocuments.organizationId,
      projectId: projectDocuments.projectId,
      name: projectDocuments.name,
      mimeType: projectDocuments.mimeType,
      storagePath: projectDocuments.storagePath,
      clientVisible: projectDocuments.clientVisible,
      contactId: projectDocuments.uploadedByContactId,
      deletedAt: projectDocuments.deletedAt,
      folder: projectDocuments.folder,
      version: projectDocuments.version,
      createdAt: projectDocuments.createdAt,
      projectPublicId: projects.publicId,
      legal: sql<boolean>`${organizations.vertical} = 'legal'`,
    })
    .from(projectDocuments)
    .innerJoin(projects, eq(projects.id, projectDocuments.projectId))
    .innerJoin(
      organizations,
      eq(organizations.id, projectDocuments.organizationId),
    )
    .where(eq(projectDocuments.id, documentId))
    .limit(1);
  return row && !row.deletedAt ? row : null;
}

/** "Снимки от работата", newest first. The portal gets only the ones shown to the client. */
export async function listWorkPhotos(
  organizationId: string,
  projectId: string,
  options: { clientOnly?: boolean } = {},
) {
  const rows = await getDatabase()
    .select({
      id: projectDocuments.id,
      name: projectDocuments.name,
      createdAt: projectDocuments.createdAt,
    })
    .from(projectDocuments)
    .where(
      and(
        eq(projectDocuments.organizationId, organizationId),
        eq(projectDocuments.projectId, projectId),
        eq(projectDocuments.folder, PHOTO_FOLDER),
        eq(projectDocuments.isLatest, true),
        isNull(projectDocuments.deletedAt),
        options.clientOnly
          ? eq(projectDocuments.clientVisible, true)
          : undefined,
      ),
    )
    .orderBy(desc(projectDocuments.createdAt), desc(projectDocuments.name));
  return rows.map((row) => ({
    id: row.id,
    caption: photoCaption(row.name),
    day: dateOnly.format(row.createdAt),
  }));
}
