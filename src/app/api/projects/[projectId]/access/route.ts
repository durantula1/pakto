import { NextResponse } from "next/server";

import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { writeXlsx } from "@/lib/spreadsheet";
import { isUuid } from "@/lib/uuid";
import { accessLabels, listCaseAccess } from "@/modules/cases/access-log";

export const runtime = "nodejs";

const at = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

/** "Кой е отварял делото" as an Excel file, for the firm's owner. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/projects/[projectId]/access">,
) {
  const { projectId } = await params;
  const context = await getOptionalTenantContext();
  if (
    !isUuid(projectId) ||
    context?.role !== "owner" ||
    context.features.vertical !== "legal"
  )
    return NextResponse.json({ error: "Не е намерено." }, { status: 404 });
  const rows = await listCaseAccess(context.organizationId, projectId, {
    limit: 20_000,
  });
  const bytes = writeXlsx(
    "Кой е отварял делото",
    [
      { header: "Кога", width: 20 },
      { header: "Кой", width: 28 },
      { header: "Клиент", width: 9 },
      { header: "Какво", width: 30 },
      { header: "Файл", width: 48 },
    ],
    rows.map((row) => [
      at.format(row.at),
      row.who,
      row.isClient ? "да" : "",
      accessLabels[row.action],
      row.detail,
    ]),
  );
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="access.xlsx"; filename*=UTF-8''${encodeURIComponent("кой е отварял делото.xlsx")}`,
      "Cache-Control": "private, no-store",
    },
  });
}
