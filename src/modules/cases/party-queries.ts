import "server-only";

import { and, arrayContains, asc, desc, eq, gte } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  caseParties,
  clients,
  projects,
  registryAlerts,
  type CasePartyRole,
  type RegistryAlertKind,
  type RegistryStatus,
} from "@/db/schema";
import { companyStates } from "@/modules/registry/watch";

export type CasePartyView = {
  id: string;
  role: CasePartyRole;
  name: string;
  eik: string | null;
  address: string | null;
  notes: string | null;
  company: { status: RegistryStatus; managers: string[] } | null;
};

export type CaseCompanyAlert = {
  id: string;
  eik: string;
  kind: RegistryAlertKind;
  summary: string;
  registryDate: string;
};

/**
 * "Страни" in the case file: the parties, the client when it is a company, what the Commercial Register says
 * about each, and the register's changes for them in the last 180 days.
 */
export async function getCaseParties(
  organizationId: string,
  projectId: string,
) {
  const db = getDatabase();
  const rows = await db
    .select({
      id: caseParties.id,
      role: caseParties.role,
      name: caseParties.name,
      eik: caseParties.eik,
      address: caseParties.address,
      notes: caseParties.notes,
    })
    .from(caseParties)
    .where(
      and(
        eq(caseParties.organizationId, organizationId),
        eq(caseParties.projectId, projectId),
      ),
    )
    .orderBy(asc(caseParties.createdAt));
  const [client] = await db
    .select({ name: clients.name, eik: clients.eik })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.organizationId, organizationId),
      ),
    )
    .limit(1);
  const eiks = [...rows.map((row) => row.eik), client?.eik ?? null].filter(
    (eik): eik is string => Boolean(eik),
  );
  const states = await companyStates(eiks);
  const since = new Date(Date.now() - 180 * 86_400_000);
  const alerts = eiks.length
    ? await db
        .select({
          id: registryAlerts.id,
          eik: registryAlerts.eik,
          kind: registryAlerts.kind,
          summary: registryAlerts.summary,
          registryDate: registryAlerts.registryDate,
        })
        .from(registryAlerts)
        .where(
          and(
            eq(registryAlerts.organizationId, organizationId),
            arrayContains(registryAlerts.projectIds, [projectId]),
            gte(registryAlerts.createdAt, since),
          ),
        )
        .orderBy(desc(registryAlerts.registryDate))
        .limit(20)
    : [];
  const company = (eik: string | null) => {
    const state = eik ? states.get(eik) : undefined;
    return state ? { status: state.status, managers: state.managers } : null;
  };
  return {
    parties: rows.map((row): CasePartyView => ({
      ...row,
      company: company(row.eik),
    })),
    client: client?.eik
      ? { name: client.name, eik: client.eik, company: company(client.eik) }
      : null,
    alerts: alerts as CaseCompanyAlert[],
  };
}

export type CasePartiesData = Awaited<ReturnType<typeof getCaseParties>>;
