import "server-only";

import { desc } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  registryAlerts,
  registryCompanies,
  registryFeedDays,
  timelineEvents,
  type RegistryAlertKind,
  type RegistryStatus,
} from "@/db/schema";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import { registryAlertLabels } from "@/modules/registry/labels";
import { watchedCompanies, type Watcher } from "@/modules/registry/watch";

/**
 * The Commercial Register's daily file on the national open data portal (data.egov.bg, Агенция по
 * вписванията, CC0): every change entered that day. Each new day is read once; the companies in the firms'
 * cases are picked out and each change becomes an alert, a notification and an entry in the case history.
 */

const API = "https://data.egov.bg/api";
const DATASET = "2df0c2af-e769-4397-be33-fcbe269806f3";
/** The first run reads only the last few days, not the history since 2008. */
const FIRST_RUN_DAYS = 3;
const MAX_DAYS_PER_RUN = 7;

type Node = Record<string, unknown>;

async function api<T>(method: string, body: unknown, timeout = 30_000) {
  const response = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`data.egov.bg ${method}: HTTP ${response.status}`);
  const data = (await response.json()) as T & { success?: boolean };
  if (data.success === false)
    throw new Error(`data.egov.bg ${method}: success=false`);
  return data;
}

/** "Търговски регистър 10.12.2026" or the older "Търговски регистър 2008-01-03 г" → "2026-12-10". */
export function feedDay(name: string) {
  const dotted = name.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (dotted) return `${dotted[3]}-${dotted[2]}-${dotted[1]}`;
  const dashed = name.match(/(\d{4})-(\d{2})-(\d{2})/);
  return dashed ? `${dashed[1]}-${dashed[2]}-${dashed[3]}` : null;
}

/** The newest daily files, newest first. */
async function latestResources(count: number) {
  const data = await api<{ resources?: { uri: string; name: string }[] }>(
    "listResources",
    {
      criteria: { dataset_uri: DATASET },
      records_per_page: count,
      page_number: 1,
    },
  );
  return (data.resources ?? [])
    .map((resource) => ({ uri: resource.uri, day: feedDay(resource.name) }))
    .filter((resource): resource is { uri: string; day: string } =>
      Boolean(resource.day),
    );
}

// The files are XML turned into JSON: attributes under "$", text under "_", every child an array.
const list = (value: unknown): Node[] =>
  Array.isArray(value)
    ? (value.filter(
        (item) => item && typeof item === "object" && !Array.isArray(item),
      ) as Node[])
    : [];
const attrs = (node: Node | undefined) =>
  (node?.["$"] ?? {}) as Record<string, string>;
const text = (value: unknown): string | null => {
  const node = list(value)[0];
  const raw = node?.["_"];
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
};

/** Every "Name" text under a node (people in Managers, Liquidators, Director, …). */
function names(node: unknown, depth = 0): string[] {
  if (depth > 6) return [];
  const found: string[] = [];
  for (const item of list(node)) {
    const own = text(item.Name);
    if (own) {
      found.push(own);
      continue;
    }
    for (const [key, value] of Object.entries(item)) {
      if (key === "$" || key === "_") continue;
      found.push(...names(value, depth + 1));
    }
  }
  return [...new Set(found)];
}

function seatText(node: Node | undefined) {
  const address = list(node?.Address)[0];
  if (!address) return null;
  const part = (key: string) => text(address[key]);
  const street = [part("Street"), part("StreetNumber")]
    .filter(Boolean)
    .join(" ");
  const parts = [
    [part("Settlement"), part("PostCode")].filter(Boolean).join(" "),
    part("Area"),
    part("HousingEstate"),
    street,
    part("Block") ? `бл. ${part("Block")}` : null,
    part("Entrance") ? `вх. ${part("Entrance")}` : null,
    part("Floor") ? `ет. ${part("Floor")}` : null,
    part("Apartment") ? `ап. ${part("Apartment")}` : null,
  ];
  const country = part("Country");
  if (country && !/^българия$/i.test(country)) parts.push(country);
  return parts.filter(Boolean).join(", ") || null;
}

/** "Решение № 385 от 09.12.2026, дело № 322/2026, Окръжен съд - Бургас" */
function actText(node: Node) {
  const act = list(node.ActData)[0];
  if (!act) return null;
  const kind = text(list(act.Type)[0]?.Name);
  const number = text(act.ActNumber);
  const date = text(act.ActDate);
  const caseNumber = text(act.CaseNumber);
  const caseYear = text(act.CaseYear);
  const court = text(list(act.BankruptcyCourt)[0]?.Name);
  return [
    [kind, number ? `№ ${number}` : null, date ? `от ${date}` : null]
      .filter(Boolean)
      .join(" "),
    caseNumber ? `дело № ${caseNumber}${caseYear ? `/${caseYear}` : ""}` : null,
    court,
  ]
    .filter(Boolean)
    .join(", ");
}

export type DeedChange = { kind: RegistryAlertKind; summary: string };
export type DeedResult = {
  eik: string;
  changes: DeedChange[];
  status: RegistryStatus | null;
  name: string | null;
  seat: string | null;
  managers: string[] | null;
};

const insolvencyElements = [
  "OpenProccedings",
  "DeclareBankrupt",
  "GeneralSeizure",
  "HoldProceedings",
  "SuspendProceedings",
  "InsolvencyData",
];
const managerElements = [
  "Managers",
  "Representatives",
  "Representatives102",
  "Representatives103",
  "BoardOfDirectors",
  "BoardOfManagers",
];

/** What changed for one company in one day's file. */
export function readDeed(deed: Node): DeedResult | null {
  const head = attrs(deed);
  const eik = head.UIC?.trim();
  if (!eik) return null;
  const changes: DeedChange[] = [];
  let status: RegistryStatus | null = null;
  let name: string | null = null;
  let seat: string | null = null;
  let managers: string[] | null = null;
  const insolvency: string[] = [];
  const liquidation: string[] = [];
  let managersChanged = false;
  let deleted = head.DeedStatus === "L" || head.DeedStatus === "C";

  for (const sub of list(deed.SubDeed)) {
    const type = attrs(sub).SubUICType;
    // Branches, pledges and distraints of a branch are not the company itself.
    if (type === "B2_Branch") continue;
    for (const [element, value] of Object.entries(sub)) {
      if (element === "$") continue;
      for (const entry of list(value)) {
        const added = attrs(entry).FieldOperation !== "Erase";
        if (element === "AddemptionOfTrader" && added) deleted = true;
        if (insolvencyElements.includes(element) && added) {
          const title = text(entry.Title);
          const act = actText(entry);
          insolvency.push(
            [title, act]
              .filter(Boolean)
              .join(": ")
              // The register leaves an empty "Дата: …" in some titles.
              .replace(/[,;.]?\s*Дата:\s*(?:…|\.{2,})?\s*(?=:|$)/gi, "")
              .trim(),
          );
        }
        if (element === "CessationOfTrade" && added)
          liquidation.push("Прекратяване на дружеството");
        if (element === "Liquidators" && added) {
          const people = names(entry.Liquidator ?? entry.Subject);
          liquidation.push(
            people.length
              ? `Ликвидатор: ${people.join(", ")}`
              : "Назначен ликвидатор",
          );
        }
        if (element === "TermsOfLiquidation" && added) {
          const term = attrs(entry).TermType;
          if (term) liquidation.push(`Срок на ликвидацията: ${term}`);
        }
        if (managerElements.includes(element)) {
          managersChanged = true;
          if (added) {
            const people = names([entry]);
            if (people.length) managers = [...(managers ?? []), ...people];
          }
        }
        if (element === "Company" && added && type === "MainCircumstances") {
          name = text([entry]);
        }
        if (element === "Seat" && added) seat = seatText(entry);
      }
    }
  }

  // A deleted company's other entries that day (managers erased and so on) are part of the deletion.
  if (deleted)
    return {
      eik,
      changes: [
        {
          kind: "deleted",
          summary: "Фирмата е заличена от Търговския регистър.",
        },
      ],
      status: "deleted",
      name: null,
      seat: null,
      managers: null,
    };
  if (insolvency.length) {
    status = "insolvency";
    changes.push({
      kind: "insolvency",
      summary: [...new Set(insolvency)].join(". "),
    });
  }
  // An insolvency also ends the company; that is not a separate liquidation.
  const winding = insolvency.length
    ? liquidation.filter((line) => line !== "Прекратяване на дружеството")
    : liquidation;
  if (winding.length) {
    status ??= "liquidation";
    changes.push({
      kind: "liquidation",
      summary: [...new Set(winding)].join(". "),
    });
  }
  if (managersChanged) {
    const people = [...new Set(managers ?? [])];
    changes.push({
      kind: "managers",
      summary: people.length
        ? `Вписано управление: ${people.join(", ")}`
        : "Заличен управител или представител.",
    });
    managers = people.length ? people : null;
  }
  if (name) changes.push({ kind: "name", summary: `Ново име: ${name}` });
  if (seat) changes.push({ kind: "seat", summary: `Нов адрес: ${seat}` });
  return { eik, changes, status, name, seat, managers };
}

/** All deeds of one day's file. */
export function deedsOf(data: unknown): Node[] {
  const root = (data as { data?: Node })?.data ?? {};
  const deeds: Node[] = [];
  for (const message of list(root.Message))
    for (const body of list(message.Body))
      for (const group of list(body.Deeds)) deeds.push(...list(group.Deed));
  return deeds;
}

const roleWords: Record<Watcher["role"], string> = {
  client: "клиент",
  opponent: "насрещна страна",
  third_party: "трето лице",
  other: "страна",
};

async function recordChanges(
  day: string,
  result: DeedResult,
  watchers: Watcher[],
) {
  const db = getDatabase();
  // The register's own state for the company, for the tags in the case file.
  await db
    .insert(registryCompanies)
    .values({
      eik: result.eik,
      name: result.name,
      seat: result.seat,
      managers: result.managers ?? [],
      status: result.status ?? "active",
      changedOn: day,
      checkedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: registryCompanies.eik,
      set: {
        ...(result.name ? { name: result.name } : {}),
        ...(result.seat ? { seat: result.seat } : {}),
        ...(result.managers ? { managers: result.managers } : {}),
        ...(result.status ? { status: result.status } : {}),
        changedOn: day,
      },
    });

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
            href: `/app/projects/${projectId}?tab=case`,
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

/** Reads one day's file and records the changes of the watched companies. */
export async function processFeedDay(
  resource: { uri: string; day: string },
  watched: Map<string, Watcher[]>,
) {
  const db = getDatabase();
  let records = 0;
  let matched = 0;
  let alerts = 0;
  // Nobody follows a company: the 11 MB file is not downloaded, the day is only marked as read.
  if (watched.size) {
    const data = await api<unknown>(
      "getResourceData",
      { resource_uri: resource.uri },
      120_000,
    );
    const deeds = deedsOf(data);
    records = deeds.length;
    // One company can appear in several deeds of a day: their changes are merged.
    const merged = new Map<string, DeedResult>();
    for (const deed of deeds) {
      const result = readDeed(deed);
      if (!result || !watched.has(result.eik)) continue;
      const before = merged.get(result.eik);
      merged.set(
        result.eik,
        before
          ? {
              eik: result.eik,
              changes: [...before.changes, ...result.changes],
              status: before.status ?? result.status,
              name: result.name ?? before.name,
              seat: result.seat ?? before.seat,
              managers: result.managers ?? before.managers,
            }
          : result,
      );
    }
    for (const result of merged.values()) {
      matched++;
      // The same kind twice in a day becomes one alert.
      const kinds = new Map<RegistryAlertKind, string[]>();
      for (const change of result.changes)
        kinds.set(change.kind, [
          ...(kinds.get(change.kind) ?? []),
          change.summary,
        ]);
      result.changes = [...kinds].map(([kind, summaries]) => ({
        kind,
        summary: [...new Set(summaries)].join(". "),
      }));
      alerts += await recordChanges(
        resource.day,
        result,
        watched.get(result.eik)!,
      );
    }
  }
  await db
    .insert(registryFeedDays)
    .values({ day: resource.day, resourceUri: resource.uri, records, matched })
    .onConflictDoNothing();
  return { day: resource.day, records, matched, alerts };
}

/** Daily: the days published since the last one read, oldest first. */
export async function runRegistryFeed() {
  const db = getDatabase();
  const [last] = await db
    .select({ day: registryFeedDays.day })
    .from(registryFeedDays)
    .orderBy(desc(registryFeedDays.day))
    .limit(1);
  const resources = await latestResources(30);
  const fresh = resources
    .filter((resource) => (last ? resource.day > last.day : true))
    .sort((a, b) => a.day.localeCompare(b.day));
  const todo = last
    ? fresh.slice(0, MAX_DAYS_PER_RUN)
    : fresh.slice(-FIRST_RUN_DAYS);
  if (!todo.length) return { days: [], newest: last?.day ?? null };
  const watched = await watchedCompanies();
  const days = [];
  for (const resource of todo)
    days.push(await processFeedDay(resource, watched));
  return { days, newest: todo.at(-1)!.day };
}

/** The newest day read, for the health check. */
export async function lastFeedDay() {
  const [row] = await getDatabase()
    .select({ day: registryFeedDays.day, at: registryFeedDays.processedAt })
    .from(registryFeedDays)
    .orderBy(desc(registryFeedDays.day))
    .limit(1);
  return row ?? null;
}
