import "server-only";

import type { TenantContext } from "@/lib/authz/tenant-context";
import { sofiaTodayIso } from "@/lib/sofia-today";
import type { FeeRow } from "@/modules/cases/fee-queries";
import { feeMatchesStatus, feeStatusOptions } from "@/modules/cases/fees";
import { getClientOption } from "@/modules/clients/queries";
import { getProjectOption } from "@/modules/projects/queries";

const datePattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The filters in the address of „Хонорари“, shared by the page and its Excel file. Unknown values fall away. */
export async function readFeeFilters(
  context: TenantContext,
  params: Record<string, string | string[] | undefined>,
) {
  const text = (name: string) =>
    typeof params[name] === "string" ? params[name] : undefined;
  const from = text("from");
  const to = text("to");
  const period =
    from &&
    to &&
    datePattern.test(from) &&
    datePattern.test(to) &&
    // 31 February passes the pattern and would break the calendar.
    [from, to].every(
      (day) => new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day,
    ) &&
    from <= to
      ? { from, to }
      : null;
  const status =
    feeStatusOptions.find((option) => option.value === text("status"))?.value ??
    "all";
  const [project, client] = await Promise.all([
    getProjectOption(context, text("projectId")),
    getClientOption(context, text("clientId")),
  ]);
  const today = sofiaTodayIso();
  return {
    today,
    period,
    status,
    project,
    client,
    filtered: Boolean(period || project || client || status !== "all"),
    matches: (fee: FeeRow) =>
      (!period || (fee.day >= period.from && fee.day <= period.to)) &&
      (!project || fee.projectId === project.id) &&
      (!client || fee.clientId === client.id) &&
      feeMatchesStatus(fee, status, today),
    /** The same filters as address parameters. */
    searchState: {
      from: period?.from,
      to: period?.to,
      projectId: project?.id,
      clientId: client?.id,
      status: status === "all" ? undefined : status,
    },
  };
}
