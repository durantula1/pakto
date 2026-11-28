import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDatabase } from "@/db";
import { featureRequests } from "@/db/schema";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { readFile } from "@/lib/storage";
import {
  extensionTypes,
  FEATURE_REQUEST_BUCKET,
} from "@/modules/feature-requests/files";
import { isPlatformAdmin } from "@/modules/platform-admin/access";

export const runtime = "nodejs";

const missing = () =>
  NextResponse.json({ error: "Не е намерено." }, { status: 404 });

/** A request's screenshot: for the people of the company that sent it, and for the platform admin. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/feature-requests/[requestId]/image">,
) {
  const { requestId } = await params;
  if (!z.uuid().safeParse(requestId).success) return missing();
  const [row] = await getDatabase()
    .select({
      organizationId: featureRequests.organizationId,
      imagePath: featureRequests.imagePath,
    })
    .from(featureRequests)
    .where(eq(featureRequests.id, requestId))
    .limit(1);
  if (!row?.imagePath) return missing();
  const context = await getOptionalTenantContext();
  if (
    context?.organizationId !== row.organizationId &&
    !(await isPlatformAdmin())
  )
    return missing();
  const bytes = await readFile(FEATURE_REQUEST_BUCKET, row.imagePath).catch(
    () => null,
  );
  if (!bytes) return missing();
  const type =
    extensionTypes[row.imagePath.split(".").pop() ?? ""] ??
    "application/octet-stream";
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
