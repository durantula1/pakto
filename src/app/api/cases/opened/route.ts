import { NextResponse } from "next/server";

import { requireProjectCapability } from "@/lib/authz/project-access";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { isUuid } from "@/lib/uuid";
import { logCaseAccess } from "@/modules/cases/access-log";
import { getPortalSession } from "@/modules/change-portal/session";

export const runtime = "nodejs";

const done = () => new NextResponse(null, { status: 204 });

/**
 * A law firm's case is on somebody's screen. Sent by the page itself (CaseOpened), because the server also renders
 * a case when the pointer only passes over its link.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    projectId?: unknown;
    portal?: unknown;
  } | null;
  if (typeof body?.portal === "string" && isUuid(body.portal)) {
    const portal = await getPortalSession(body.portal);
    if (portal?.organizationVertical === "legal")
      await logCaseAccess({
        organizationId: portal.organizationId,
        projectId: portal.projectId,
        contactId: portal.contactId,
        action: "portal_open",
      });
    return done();
  }
  if (typeof body?.projectId !== "string" || !isUuid(body.projectId))
    return done();
  const context = await getOptionalTenantContext();
  if (context?.features.vertical !== "legal") return done();
  const allowed = await requireProjectCapability(
    context,
    body.projectId,
    "view",
  ).then(
    () => true,
    () => false,
  );
  if (allowed)
    await logCaseAccess({
      organizationId: context.organizationId,
      projectId: body.projectId,
      userId: context.userId,
      action: "open",
    });
  return done();
}
