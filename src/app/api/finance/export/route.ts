import { NextResponse } from "next/server";

import { readReceiptFilters } from "@/app/app/finance/finance-params";
import {
  kindOptions,
  methodOptions,
} from "@/app/app/finance/finance-filters";
import { can } from "@/lib/authz/permissions";
import { getCurrentMember } from "@/lib/authz/project-access";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { writeXlsx } from "@/lib/spreadsheet";
import { listReceipts } from "@/modules/finance/queries";

export const runtime = "nodejs";

const EXPORT_LIMIT = 20_000;

/** The payments the page shows, with the same filters, as an Excel file for the accountant. */
export async function GET(request: Request) {
  const context = await getOptionalTenantContext();
  if (
    !context?.features.finance ||
    !can(await getCurrentMember(context), "finance.view")
  )
    return NextResponse.json({ error: "Не е намерено." }, { status: 404 });
  const { filters } = await readReceiptFilters(
    context,
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const rows = await listReceipts(context, { ...filters, limit: EXPORT_LIMIT });
  const legal = context.features.vertical === "legal";
  const label = (options: { value: string; label: string }[], value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  const bytes = writeXlsx(
    "Плащания",
    [
      { header: "Дата", width: 12 },
      { header: "Клиент", width: 28 },
      { header: legal ? "Дело" : "Проект", width: 32 },
      { header: legal ? "Хонорар" : "Вноска", width: 32 },
      { header: "Вид", width: 14 },
      { header: "Начин на плащане", width: 18 },
      { header: "Сума", width: 14 },
      { header: "Валута", width: 9 },
      { header: "Бележка", width: 40 },
    ],
    rows.map((row) => [
      { date: row.receivedOn },
      row.clientName,
      row.projectName,
      row.installmentTitle,
      row.correctionOfId ? "Корекция" : label(kindOptions, row.kind),
      label(methodOptions, row.method),
      Number(row.amount),
      row.currency,
      row.note,
    ]),
  );
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="plashtania.xlsx"; filename*=UTF-8''${encodeURIComponent(`Плащания ${filters.from} – ${filters.to}.xlsx`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
