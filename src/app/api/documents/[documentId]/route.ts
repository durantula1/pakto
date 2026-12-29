import { after, NextResponse } from "next/server";

import { requireProjectCapability } from "@/lib/authz/project-access";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { readFile } from "@/lib/storage";
import { isUuid } from "@/lib/uuid";
import { getPortalSession } from "@/modules/change-portal/session";
import { DOCUMENT_BUCKET, inlineTypes } from "@/modules/documents/config";
import { logCaseAccess } from "@/modules/cases/access-log";
import { getDocumentAccess } from "@/modules/documents/queries";

export const runtime = "nodejs";

const notFound = () => NextResponse.json({ error: "Не е намерено." }, { status: 404 });

/**
 * A case file from private storage. Staff need view access to the case; the client sees files shared
 * with them and the ones they uploaded, through the portal session of that case.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/documents/[documentId]">) {
  const { documentId } = await params;
  if (!isUuid(documentId)) return notFound();
  const document = await getDocumentAccess(documentId);
  if (!document) return notFound();

  let authorized = false;
  let clientId: string | null = null;
  const context = await getOptionalTenantContext();
  if (context?.organizationId === document.organizationId) {
    authorized = await requireProjectCapability(context, document.projectId, "view").then(() => true, () => false);
  }
  if (!authorized && (document.clientVisible || document.contactId)) {
    const portal = await getPortalSession(document.projectPublicId);
    authorized = !!portal && portal.projectId === document.projectId && (document.clientVisible || document.contactId === portal.contactId);
    if (authorized) clientId = portal!.contactId;
  }
  if (!authorized) return notFound();

  const bytes = await readFile(DOCUMENT_BUCKET, document.storagePath).catch(() => null);
  if (!bytes) return NextResponse.json({ error: "Файлът не е достъпен." }, { status: 503 });
  const inline = inlineTypes.has(document.mimeType) && !new URL(request.url).searchParams.has("download");
  if (document.legal)
    after(() =>
      logCaseAccess({
        organizationId: document.organizationId,
        projectId: document.projectId,
        ...(clientId
          ? { contactId: clientId, action: "portal_file" as const }
          : {
              userId: context?.userId,
              action: inline ? ("view_file" as const) : ("download_file" as const),
            }),
        detail: document.name,
      }),
    );
  const asciiName = document.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": document.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(document.name)}`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
