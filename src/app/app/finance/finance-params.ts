import "server-only";

import type { TenantContext } from "@/lib/authz/tenant-context";
import { getClientOption } from "@/modules/clients/queries";
import {
  defaultReceiptRange,
  type ReceiptFilters,
} from "@/modules/finance/queries";
import { getProjectOption } from "@/modules/projects/queries";
import { kindOptions, methodOptions } from "./finance-filters";

const datePattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The payment filters of the address, shared by the page and its Excel export. Unknown values fall back. */
export async function readReceiptFilters(
  context: TenantContext,
  params: Record<string, string | string[] | undefined>,
) {
  const defaults = defaultReceiptRange();
  const requestedFrom =
    typeof params.from === "string" && datePattern.test(params.from)
      ? params.from
      : defaults.from;
  const requestedTo =
    typeof params.to === "string" && datePattern.test(params.to)
      ? params.to
      : defaults.to;
  const from = requestedFrom <= requestedTo ? requestedFrom : defaults.from;
  const to = requestedFrom <= requestedTo ? requestedTo : defaults.to;
  const kind = kindOptions.some((item) => item.value === params.kind)
    ? String(params.kind)
    : "all";
  const method = methodOptions.some((item) => item.value === params.method)
    ? String(params.method)
    : "all";
  const [project, client] = await Promise.all([
    getProjectOption(
      context,
      typeof params.projectId === "string" ? params.projectId : undefined,
    ),
    getClientOption(
      context,
      typeof params.clientId === "string" ? params.clientId : undefined,
    ),
  ]);
  const filters = {
    from,
    to,
    projectId: project?.id,
    clientId: client?.id,
    kind: kind === "all" ? undefined : (kind as ReceiptFilters["kind"]),
    method: method === "all" ? undefined : method,
  };
  return { defaults, filters, project, client, kind, method };
}
