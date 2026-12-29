import { after, NextResponse } from "next/server";

import { requireProjectCapability } from "@/lib/authz/project-access";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { readFile } from "@/lib/storage";
import { isUuid } from "@/lib/uuid";
import { getDatabase } from "@/db";
import { and, eq, isNull } from "drizzle-orm";
import { projectDocuments, projects } from "@/db/schema";
import { DOCUMENT_BUCKET } from "@/modules/documents/config";
import { logCaseAccess } from "@/modules/cases/access-log";
import { buildZip } from "@/modules/documents/zip";

export const runtime = "nodejs";

/** "Свали всичко": the case's latest files as one ZIP, in their folders. */
export async function GET(_request: Request, { params }: RouteContext<"/api/projects/[projectId]/documents">) {
  const { projectId } = await params;
  const context = await getOptionalTenantContext();
  if (!context || !isUuid(projectId)) return NextResponse.json({ error: "Не е намерено." }, { status: 404 });
  const allowed = await requireProjectCapability(context, projectId, "view").then(() => true, () => false);
  if (!allowed) return NextResponse.json({ error: "Не е намерено." }, { status: 404 });
  const db = getDatabase();
  const [project] = await db.select({ name: projects.name }).from(projects).where(and(eq(projects.id, projectId), eq(projects.organizationId, context.organizationId))).limit(1);
  const rows = await db.select({ folder: projectDocuments.folder, name: projectDocuments.name, storagePath: projectDocuments.storagePath, createdAt: projectDocuments.createdAt })
    .from(projectDocuments)
    .where(and(eq(projectDocuments.organizationId, context.organizationId), eq(projectDocuments.projectId, projectId), eq(projectDocuments.isLatest, true), isNull(projectDocuments.deletedAt)));
  const files = [];
  for (const row of rows) {
    const bytes = await readFile(DOCUMENT_BUCKET, row.storagePath).catch(() => null);
    if (bytes) files.push({ name: row.folder ? `${row.folder}/${row.name}` : row.name, bytes, modified: row.createdAt });
  }
  if (context.features.vertical === "legal")
    after(() => logCaseAccess({ organizationId: context.organizationId, projectId, userId: context.userId, action: "download_all" }));
  const zip = buildZip(files);
  const name = `${(project?.name ?? "файлове").replace(/[\\/:*?"<>|]+/g, " ").trim()}.zip`;
  return new NextResponse(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zip.byteLength),
      "Content-Disposition": `attachment; filename="files.zip"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
