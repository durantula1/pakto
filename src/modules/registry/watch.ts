import "server-only";

import { and, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  caseParties,
  clients,
  organizations,
  projects,
  registryCompanies,
} from "@/db/schema";
import { lookupCompany } from "@/modules/registry/portal";

/**
 * Called when an ЕИК is saved on a client or a party: reads the company once, so the case shows its state
 * (in liquidation, in insolvency) right away. Later changes come from the daily re-read in monitor.ts.
 */
export async function watchCompany(eik: string) {
  try {
    const [known] = await getDatabase()
      .select({ checkedAt: registryCompanies.checkedAt })
      .from(registryCompanies)
      .where(eq(registryCompanies.eik, eik))
      .limit(1);
    if (known && Date.now() - known.checkedAt.getTime() < 86_400_000) return;
    await lookupCompany(eik, { fresh: true });
  } catch (cause) {
    // The register being down must not stop saving a client.
    console.error("[registry-watch]", eik, cause);
  }
}

export type CompanyState = typeof registryCompanies.$inferSelect;

export async function companyStates(eiks: string[]) {
  const unique = [...new Set(eiks.filter(Boolean))];
  if (!unique.length) return new Map<string, CompanyState>();
  const rows = await getDatabase()
    .select()
    .from(registryCompanies)
    .where(inArray(registryCompanies.eik, unique));
  return new Map(rows.map((row) => [row.eik, row]));
}

export type Watcher = {
  organizationId: string;
  projectId: string;
  /** "Клиент" or the party's role, for the alert text. */
  role: "client" | "opponent" | "third_party" | "other";
  name: string;
};

/**
 * Every ЕИК a law firm follows: its company clients (through their open cases) and the parties of its open
 * cases. Archived cases and closed firms are left out.
 */
export async function watchedCompanies() {
  const db = getDatabase();
  const open = and(
    ne(projects.status, "archived"),
    eq(organizations.vertical, "legal"),
    isNull(organizations.closureRequestedAt),
  );
  const fromClients = await db
    .select({
      eik: clients.eik,
      organizationId: projects.organizationId,
      projectId: projects.id,
      name: clients.name,
    })
    .from(clients)
    .innerJoin(
      projects,
      and(
        eq(projects.clientId, clients.id),
        eq(projects.organizationId, clients.organizationId),
      ),
    )
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(isNotNull(clients.eik), isNull(clients.mergedIntoId), open));
  const fromParties = await db
    .select({
      eik: caseParties.eik,
      organizationId: caseParties.organizationId,
      projectId: caseParties.projectId,
      name: caseParties.name,
      role: caseParties.role,
    })
    .from(caseParties)
    .innerJoin(
      projects,
      and(
        eq(projects.id, caseParties.projectId),
        eq(projects.organizationId, caseParties.organizationId),
      ),
    )
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(isNotNull(caseParties.eik), open));
  const watched = new Map<string, Watcher[]>();
  const add = (eik: string | null, watcher: Watcher) => {
    if (!eik) return;
    watched.set(eik, [...(watched.get(eik) ?? []), watcher]);
  };
  for (const row of fromClients) add(row.eik, { ...row, role: "client" });
  for (const row of fromParties) add(row.eik, row);
  return watched;
}
