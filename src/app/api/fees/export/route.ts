import { NextResponse } from "next/server";

import { readFeeFilters } from "@/app/app/fees/fee-filters";
import { can } from "@/lib/authz/permissions";
import { getCurrentMember } from "@/lib/authz/project-access";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { writeXlsx } from "@/lib/spreadsheet";
import { listFees } from "@/modules/cases/fee-queries";
import { feeRest, feeStatus, feeStatusLabels } from "@/modules/cases/fees";

export const runtime = "nodejs";

/** The fees „Хонорари“ shows, with the same filters, as an Excel file. */
export async function GET(request: Request) {
  const context = await getOptionalTenantContext();
  if (
    !context?.features.finance ||
    context.features.vertical !== "legal" ||
    !can(await getCurrentMember(context), "finance.view")
  )
    return NextResponse.json({ error: "Не е намерено." }, { status: 404 });
  const { matches, today } = await readFeeFilters(
    context,
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const fees = (await listFees(context)).filter(matches);
  const bytes = writeXlsx(
    "Хонорари",
    [
      { header: "Клиент", width: 28 },
      { header: "Дело", width: 32 },
      { header: "Хонорар", width: 36 },
      { header: "Падеж", width: 12 },
      { header: "Договорено (€)", width: 15 },
      { header: "Платено (€)", width: 14 },
      { header: "Остатък (€)", width: 14 },
      { header: "Статус", width: 17 },
      { header: "Последно плащане", width: 17 },
    ],
    fees.map((fee) => [
      fee.clientName,
      fee.projectName,
      fee.title,
      fee.dueOn ? { date: fee.dueOn } : null,
      fee.amountMinor / 100,
      Math.min(fee.receivedMinor, fee.amountMinor) / 100,
      feeRest(fee) / 100,
      feeStatusLabels[feeStatus(fee, today)],
      fee.paidOn ? { date: fee.paidOn } : null,
    ]),
  );
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="honorari.xlsx"; filename*=UTF-8''${encodeURIComponent(`Хонорари ${today}.xlsx`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
