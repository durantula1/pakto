"use server";

import { requireTenantContext } from "@/lib/authz/tenant-context";
import { lookupCompany, type CompanyInfo } from "@/modules/registry/portal";

export type LookupResult = { error?: string; company?: CompanyInfo };

/** "Попълни от регистъра": name, seat and managers of a company by its ЕИК, for the client and party forms. */
export async function lookupCompanyAction(eik: string): Promise<LookupResult> {
  await requireTenantContext();
  try {
    const company = await lookupCompany(String(eik ?? ""));
    if (!company)
      return { error: "Няма фирма с този ЕИК в Търговския регистър." };
    return { company };
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : "Справката не стана.",
    };
  }
}
