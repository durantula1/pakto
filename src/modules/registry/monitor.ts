import "server-only";

import { asc, inArray } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  registryAlerts,
  registryCompanies,
  timelineEvents,
  type RegistryAlertKind,
} from "@/db/schema";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import { registryAlertLabels } from "@/modules/registry/labels";
import { fromPortal, type CompanyInfo } from "@/modules/registry/portal";
import { watchedCompanies, type Watcher } from "@/modules/registry/watch";

/**
 * Daily check of the companies in the law firms' cases (company clients and "Страни"). Each watched ЕИК is
 * read again from the Commercial Register's public portal and compared with what Pakto saw last time; each
 * difference becomes an alert, a notification and an entry in the case history.
 *
 * The register's daily open-data file on data.egov.bg was the first source, but that portal refuses the
 * server's address (HTTP 403 since the first run, 15.12.2026), so the companies are read one by one.
 * The portal answers 429 to quick bursts: one request every few seconds, the longest-unchecked first, and
 * whatever does not fit in a run waits for the next day.
 */

const PAUSE_MS = 4_000;
const LIMITED_PAUSE_MS = 60_000;
/** The cron route has 600 s and the ECB rate is read first. */
const BUDGET_MS = 8 * 60_000;

type Change = { kind: RegistryAlertKind; summary: string };

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const sameList = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

const statusChange: Partial<Record<CompanyInfo["status"], Change>> = {
  insolvency: {
    kind: "insolvency",
    summary: "Фирмата е вписана в несъстоятелност.",
  },
  liquidation: { kind: "liquidation", summary: "Фирмата е в ликвидация." },
  deleted: {
    kind: "deleted",
    summary: "Фирмата е заличена от Търговския регистър.",
  },
};

/** What differs between the company as Pakto last saw it and as the register shows it now. */
export function companyChanges(
  before: typeof registryCompanies.$inferSelect,
  now: CompanyInfo,
): Change[] {
  const changes: Change[] = [];
  if (now.status !== before.status && statusChange[now.status])
    changes.push(statusChange[now.status]!);
  // A deleted company's other entries are part of the deletion.
  if (now.status === "deleted") return changes;
  if (!sameList(before.managers, now.managers))
    changes.push({
      kind: "managers",
      summary: now.managers.length
        ? `Вписано управление: ${now.managers.join(", ")}`
        : "Заличен управител или представител.",
    });
  if (before.name && now.name !== before.name)
    changes.push({ kind: "name", summary: `Ново име: ${now.name}` });
  if (before.seat && now.seat && now.seat !== before.seat)
    changes.push({ kind: "seat", summary: `Нов адрес: ${now.seat}` });
  return changes;
}

async function readWithRetry(eik: string) {
  try {
    return await fromPortal(eik);
  } catch (cause) {
    if (!String(cause).includes("HTTP 429")) throw cause;
    await sleep(LIMITED_PAUSE_MS);
    return fromPortal(eik);
  }
}

/** Daily: re-reads the watched companies, longest-unchecked first, and records what changed. */
export async function runRegistryWatch() {
  const started = Date.now();
  const db = getDatabase();
  const today = sofiaTodayIso();
  const watched = await watchedCompanies();
  const eiks = [...watched.keys()];
  if (!eiks.length)
    return { watched: 0, checked: 0, failed: 0, alerts: 0, errors: [] };
  const known = new Map(
    (
      await db
        .select()
        .from(registryCompanies)
        .where(inArray(registryCompanies.eik, eiks))
        .orderBy(asc(registryCompanies.checkedAt))
    ).map((row) => [row.eik, row]),
  );
  // Never read first, then the oldest reads.
  const order = [
    ...eiks.filter((eik) => !known.has(eik)),
    ...[...known.keys()],
  ];
  let checked = 0;
  let failed = 0;
  let alerts = 0;
  const errors: string[] = [];
  for (const eik of order) {
    if (Date.now() - started > BUDGET_MS) break;
    if (checked + failed) await sleep(PAUSE_MS);
    let info: CompanyInfo | null;
    try {
      info = await readWithRetry(eik);
    } catch (cause) {
      failed++;
      errors.push(
        `${eik}: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
      // Still limited after a minute's wait: the rest waits for tomorrow.
      if (String(cause).includes("HTTP 429")) break;
      continue;
    }
    checked++;
    // An ЕИК the register does not know (a typo in a party) has nothing to follow.
    if (!info) continue;
    const before = known.get(eik);
    const changes = before?.name ? companyChanges(before, info) : [];
    await db
      .insert(registryCompanies)
      .values({
        eik,
        name: info.name,
        legalForm: info.legalForm,
        seat: info.seat,
        managers: info.managers,
        status: info.status,
        checkedAt: new Date(),
        ...(changes.length ? { changedOn: today } : {}),
      })
      .onConflictDoUpdate({
        target: registryCompanies.eik,
        set: {
          name: info.name,
          legalForm: info.legalForm,
          seat: info.seat,
          managers: info.managers,
          status: info.status,
          checkedAt: new Date(),
          ...(changes.length ? { changedOn: today } : {}),
        },
      });
    if (changes.length)
      alerts += await recordChanges(today, { eik, changes }, watched.get(eik)!);
  }
  return {
    watched: eiks.length,
    checked,
    failed,
    alerts,
    errors: errors.slice(0, 5),
  };
}

const roleWords: Record<Watcher["role"], string> = {
  client: "клиент",
  opponent: "насрещна страна",
  third_party: "трето лице",
  other: "страна",
};

async function recordChanges(
  day: string,
  result: { eik: string; changes: Change[] },
  watchers: Watcher[],
) {
  const db = getDatabase();
  const byOrganization = new Map<string, Watcher[]>();
  for (const watcher of watchers)
    byOrganization.set(watcher.organizationId, [
      ...(byOrganization.get(watcher.organizationId) ?? []),
      watcher,
    ]);
  let alerts = 0;
  for (const [organizationId, list] of byOrganization) {
    const projectIds = [...new Set(list.map((watcher) => watcher.projectId))];
    const who = list[0]!;
    for (const change of result.changes) {
      // The alert, its notices and the case history are written together: a failure part-way would
      // otherwise leave the alert recorded and the next run would skip its notices.
      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(registryAlerts)
          .values({
            organizationId,
            eik: result.eik,
            kind: change.kind,
            summary: change.summary.slice(0, 1000),
            registryDate: day,
            projectIds,
          })
          .onConflictDoNothing()
          .returning({ id: registryAlerts.id });
        if (!row) return false;
        for (const projectId of projectIds) {
          const watcher =
            list.find((item) => item.projectId === projectId) ?? who;
          const role = roleWords[watcher.role];
          await notifyProjectStaff(tx, {
            organizationId,
            projectId,
            eventType: "registry_change",
            title: `${registryAlertLabels[change.kind]}: ${watcher.name}`,
            body: `${role.charAt(0).toUpperCase()}${role.slice(1)} по делото, ЕИК ${result.eik}. ${change.summary}`,
            href: `/app/projects/${projectId}?tab=parties`,
          });
          await tx.insert(timelineEvents).values({
            organizationId,
            projectId,
            actorType: "system",
            actorId: null,
            eventType: "registry_change",
            visibility: "internal",
            metadata: {
              eik: result.eik,
              kind: change.kind,
              name: watcher.name,
              summary: change.summary,
              registryDate: day,
            },
          });
        }
        return true;
      });
      if (created) alerts++;
    }
  }
  return alerts;
}
