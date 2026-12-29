"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  caseDetails,
  caseProceedings,
  clients,
  epepCaseKinds,
  epepCourts,
  projectContacts,
  projectMembers,
  projects,
  timelineEvents,
  type CaseKind,
} from "@/db/schema";
import { requirePermission } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { isValidEik, normalizeEik } from "@/lib/eik";
import { createClient, normalizePhone } from "@/modules/clients/operations";
import { caseNumberIn, kindHintIn, matchCourt } from "@/modules/epep/case-list";
import { EpepError } from "@/modules/epep/client";
import { caseKindFor, instanceFor } from "@/modules/epep/kinds";
import { lookupAnyKind, rememberedGid } from "@/modules/epep/lookup";
import { getLookupLists, runEpepSync } from "@/modules/epep/sync";

/** Rows sent in one call; the page sends a longer list in parts. */
const MAX_ROWS = 100;

const cell = (max: number) =>
  z
    .string()
    .trim()
    .max(max * 4)
    .optional()
    .transform((value) => (value ? value.slice(0, max) : ""));

const rowSchema = z.object({
  name: cell(160),
  client: cell(200),
  email: cell(200),
  phone: cell(40),
  eik: cell(20),
  court: cell(120),
  caseNumber: cell(60),
  kind: cell(60),
  reference: cell(80),
  /** The case found in ЕПЕП; without it the row is saved as typed and is not followed there. */
  epep: z
    .object({
      courtId: z.number().int().positive(),
      kindId: z.number().int().positive(),
      number: z.number().int().positive().max(9_999_999),
      year: z.number().int().min(1950).max(2100),
    })
    .nullish(),
});
export type ImportRow = z.input<typeof rowSchema>;
type Row = z.output<typeof rowSchema>;

/** "Гражданско", "търговско дело", "консултация" and the like, as a lawyer would type them. */
function kindOf(text: string): CaseKind {
  const value = text.toLowerCase();
  if (value.includes("консулт") || value.includes("съвет")) return "advice";
  if (
    /^анд|^нахд/.test(value.replace(/\./g, "")) ||
    (value.includes("админ") && value.includes("наказ"))
  )
    return "admin_penal";
  if (value.includes("наказ") || /^н[оч]хд/.test(value.replace(/\./g, "")))
    return "criminal";
  if (value.includes("админ") || value.startsWith("адм"))
    return "administrative";
  if (/търг|(^|[.чвк])т\./.test(value) || value.includes("несъстоят"))
    return "commercial";
  if (value.includes("изпълн") || value.includes("чси")) return "enforcement";
  return "civil";
}

const key = (value: string) => value.toLowerCase().replace(/\s+/g, "");

/** What names a case the firm already has: court, number and year, with the kind when it is known. */
const caseKey = (
  courtId: number,
  number: number,
  year: number,
  kindId?: number | null,
) => `${courtId}|${number}/${year}${kindId ? `|${kindId}` : ""}`;

type Court = { id: number; name: string };

/** Everything the firm already has, to match clients and skip cases that are already in Pakto. */
async function existingData(organizationId: string) {
  const db = getDatabase();
  const [clientRows, proceedingRows, projectRows, courts] = await Promise.all([
    db
      .select({
        id: clients.id,
        name: clients.name,
        email: clients.email,
        phone: clients.phone,
        eik: clients.eik,
      })
      .from(clients)
      .where(
        and(
          eq(clients.organizationId, organizationId),
          isNull(clients.mergedIntoId),
          isNull(clients.archivedAt),
        ),
      ),
    db
      .select({
        caseNumber: caseProceedings.caseNumber,
        court: caseProceedings.court,
        courtId: caseProceedings.epepCourtId,
        kindId: caseProceedings.epepCaseKindId,
        number: caseProceedings.epepRegNumber,
        year: caseProceedings.epepRegYear,
      })
      .from(caseProceedings)
      .where(eq(caseProceedings.organizationId, organizationId)),
    db
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.organizationId, organizationId)),
    db.select({ id: epepCourts.id, name: epepCourts.name }).from(epepCourts),
  ]);
  const linked = new Set<string>();
  const typed = new Set<string>();
  const numbers = new Set<string>();
  for (const row of proceedingRows) {
    if (row.courtId && row.kindId && row.number && row.year) {
      linked.add(caseKey(row.courtId, row.number, row.year, row.kindId));
      continue;
    }
    if (!row.caseNumber) continue;
    numbers.add(key(row.caseNumber));
    const parts = caseNumberIn(row.caseNumber);
    const court = row.court
      ? matchCourt(row.court, courts, kindHintIn(row.caseNumber))
      : null;
    if (parts && court)
      typed.add(caseKey(court.court.id, parts.number, parts.year));
  }
  return {
    clients: clientRows,
    linked,
    typed,
    numbers,
    names: new Set(projectRows.map((row) => key(row.name))),
    courts,
  };
}

type Existing = Awaited<ReturnType<typeof existingData>>;

function findClient(existing: Existing, row: Row) {
  const eik = row.eik ? normalizeEik(row.eik) : "";
  const email = row.email.toLowerCase();
  const phone = normalizePhone(row.phone);
  const strong =
    eik || email || phone
      ? existing.clients.find(
          (client) =>
            (eik && client.eik === eik) ||
            (email && client.email?.toLowerCase() === email) ||
            (phone && normalizePhone(client.phone) === phone),
        )
      : undefined;
  if (strong) return strong;
  if (eik || email || phone) return null;
  // Only a name: the same client only when exactly one has that name, never a guess between two.
  const named = existing.clients.filter(
    (client) => row.client && key(client.name) === key(row.client),
  );
  return named.length === 1 ? named[0]! : null;
}

/** Why the row cannot be saved, or null when it can. */
function problemOf(row: Row, existing: Existing, seen: Set<string>) {
  if (row.client.length < 2) return "Няма клиент.";
  if (row.email && !z.email().safeParse(row.email).success)
    return "Имейлът не е верен.";
  if (row.eik && !isValidEik(normalizeEik(row.eik))) return "ЕИК не е верен.";
  if (row.epep) {
    const { courtId, kindId, number, year } = row.epep;
    const full = caseKey(courtId, number, year, kindId);
    if (existing.linked.has(full)) return "Делото вече е в Pakto.";
    if (existing.typed.has(caseKey(courtId, number, year)))
      return "Делото вече е в Pakto, но не е свързано с ЕПЕП. Свържи го от „Производства“ в делото.";
    if (seen.has(full)) return "Повтаря ред по-горе.";
    seen.add(full);
    return null;
  }
  if (row.caseNumber) {
    const parts = caseNumberIn(row.caseNumber);
    const court = row.court
      ? matchCourt(row.court, existing.courts, kindHintIn(row.caseNumber ?? ""))
      : null;
    const place =
      parts && court ? caseKey(court.court.id, parts.number, parts.year) : null;
    if (
      place
        ? existing.typed.has(place) ||
          [...existing.linked].some((item) => item.startsWith(`${place}|`))
        : existing.numbers.has(key(row.caseNumber))
    )
      return "Дело с този номер вече е в Pakto.";
    const mark = place ?? `n:${key(row.caseNumber)}`;
    if (seen.has(mark)) return "Повтаря номера от ред по-горе.";
    seen.add(mark);
    return null;
  }
  const name = key(caseName(row));
  if (existing.names.has(name)) return "Дело с това име вече е в Pakto.";
  if (seen.has(`p:${name}`)) return "Повтаря ред по-горе.";
  seen.add(`p:${name}`);
  return null;
}

/** A row without a case name is named after the client and the number. */
function caseName(row: Row, number = row.caseNumber) {
  return (row.name || [row.client, number].filter(Boolean).join(" · ")).slice(
    0,
    160,
  );
}

async function importer() {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Вносът на дела е за адвокатски кантори.");
  await requirePermission(context, "projects.create");
  return context;
}

export type FoundCase = {
  kindId: number;
  kind: string;
  judge: string | null;
  formed: string | null;
  restricted: boolean;
};
export type CaseLookup =
  | { state: "found"; matches: FoundCase[] }
  | { state: "duplicate"; message: string }
  | { state: "error"; message: string };

/** One row of the list: what ЕПЕП has under this court, number and year. Saves nothing. */
export async function lookupListedCaseAction(input: {
  courtId: number;
  number: number;
  year: number;
}): Promise<CaseLookup> {
  try {
    const { courtId, number, year } = z
      .object({
        courtId: z.number().int().positive(),
        number: z.number().int().positive().max(9_999_999),
        year: z.number().int().min(1950).max(2100),
      })
      .parse(input);
    const context = await importer();
    const [existing, { kinds }] = await Promise.all([
      existingData(context.organizationId),
      getLookupLists(),
    ]);
    const place = caseKey(courtId, number, year);
    if (existing.typed.has(place))
      return {
        state: "duplicate",
        message:
          "Вече е в Pakto, но не е свързано с ЕПЕП. Свържи го от „Производства“ в делото.",
      };
    const cases = await lookupAnyKind(courtId, number, year);
    const matches = cases.flatMap((item) => {
      const kind = kinds.find((option) => option.name === item.caseKindName);
      return kind
        ? [
            {
              kindId: kind.id,
              kind: kind.name,
              judge: item.judgeReporter ?? null,
              formed: item.formationDate?.slice(0, 10) ?? null,
              restricted: Boolean(item.restrictedAccess),
            },
          ]
        : [];
    });
    const fresh = matches.filter(
      (item) =>
        !existing.linked.has(caseKey(courtId, number, year, item.kindId)),
    );
    if (matches.length && !fresh.length)
      return { state: "duplicate", message: "Делото вече е в Pakto." };
    return { state: "found", matches: fresh };
  } catch (cause) {
    if (!(cause instanceof EpepError)) console.error("[case-list]", cause);
    return {
      state: "error",
      message:
        cause instanceof EpepError
          ? cause.message
          : "Проверката не успя. Опитай отново.",
    };
  }
}

export type ImportResult = {
  /** One entry per row, in the order sent. */
  rows: { saved: boolean; message: string | null }[];
  error?: string;
};

/**
 * Creates a case (client, case, first proceeding) for every row that is not in Pakto yet. Nothing is sent to
 * anyone: no client email and no portal link. Hearings and acts of the cases found in ЕПЕП are read after the
 * answer, and by the scheduled reading if there are many. Sending the same rows again creates nothing twice.
 */
export async function importCasesAction(
  input: ImportRow[],
): Promise<ImportResult> {
  const results: ImportResult["rows"] = [];
  try {
    const context = await importer();
    const rows = z.array(rowSchema).max(MAX_ROWS).parse(input);
    const db = getDatabase();
    const [existing, kinds] = await Promise.all([
      existingData(context.organizationId),
      db.select().from(epepCaseKinds),
    ]);
    const seen = new Set<string>();
    let linked = 0;
    for (const row of rows) {
      const court: Court | undefined = row.epep
        ? existing.courts.find((item) => item.id === row.epep!.courtId)
        : undefined;
      const epepKind = row.epep
        ? kinds.find((item) => item.id === row.epep!.kindId)
        : undefined;
      const problem =
        row.epep && (!court || !epepKind)
          ? "Избери съд и вид дело от списъка на ЕПЕП."
          : problemOf(row, existing, seen);
      if (problem) {
        results.push({ saved: false, message: problem });
        continue;
      }
      const kind = epepKind ? caseKindFor(epepKind.name) : kindOf(row.kind);
      const courtName = court?.name.slice(0, 120) ?? row.court;
      const caseNumber = epepKind
        ? `${epepKind.name} № ${row.epep!.number}/${row.epep!.year}`.slice(
            0,
            60,
          )
        : row.caseNumber;
      const name = caseName(row, caseNumber);
      const known = findClient(existing, row);
      const eik = row.eik ? normalizeEik(row.eik) : null;
      try {
        await db.transaction(async (tx) => {
          const contact = known
            ? { name: known.name, email: known.email, phone: known.phone }
            : {
                name: row.client,
                email: row.email.toLowerCase() || null,
                phone: row.phone || null,
              };
          const clientId =
            known?.id ??
            (await createClient(tx, {
              organizationId: context.organizationId,
              createdBy: context.userId,
              ...contact,
              eik,
            }));
          const [project] = await tx
            .insert(projects)
            .values({
              organizationId: context.organizationId,
              clientId,
              name,
              siteAddress: courtName,
              reference: row.reference || null,
              createdBy: context.userId,
            })
            .returning({ id: projects.id });
          await tx.insert(caseDetails).values({
            projectId: project!.id,
            organizationId: context.organizationId,
            caseKind: kind,
          });
          if (kind !== "advice" || courtName || caseNumber)
            await tx.insert(caseProceedings).values({
              organizationId: context.organizationId,
              projectId: project!.id,
              position: 1,
              instance: epepKind
                ? instanceFor(epepKind.name, courtName)
                : kind === "enforcement"
                  ? "enforcement"
                  : "first",
              court: courtName || null,
              caseNumber: caseNumber || null,
              ...(row.epep && epepKind
                ? {
                    epepCourtId: row.epep.courtId,
                    epepCaseKindId: row.epep.kindId,
                    epepRegNumber: row.epep.number,
                    epepRegYear: row.epep.year,
                    epepGid: rememberedGid(
                      row.epep.courtId,
                      row.epep.number,
                      row.epep.year,
                      epepKind.name,
                    ),
                    epepLinkedBy: context.userId,
                  }
                : {}),
            });
          await tx.insert(projectMembers).values({
            projectId: project!.id,
            userId: context.userId,
            permission: "view",
          });
          await tx.insert(projectContacts).values({
            projectId: project!.id,
            organizationId: context.organizationId,
            clientId,
            ...contact,
            portalRole: "approver",
            isPrimary: true,
          });
          await tx.insert(timelineEvents).values({
            organizationId: context.organizationId,
            projectId: project!.id,
            actorType: "staff",
            actorId: context.userId,
            eventType: "project_created",
            visibility: "internal",
            metadata: { projectName: name, imported: true },
          });
          // The next rows of the same client find this one.
          if (!known) existing.clients.push({ id: clientId, ...contact, eik });
        });
        if (row.epep) linked++;
        results.push({ saved: true, message: null });
      } catch (cause) {
        // One bad row does not stop the rest.
        console.error("[case-import] row", cause);
        results.push({
          saved: false,
          message: "Редът не беше записан. Опитай отново.",
        });
      }
    }
    if (linked)
      after(() =>
        runEpepSync().catch((cause) =>
          console.error("[case-import] sync", cause),
        ),
      );
    revalidatePath("/app/projects");
    revalidatePath("/app/clients");
    revalidatePath("/app");
    return { rows: results };
  } catch (cause) {
    console.error("[case-import]", cause);
    return {
      rows: results,
      error:
        cause instanceof Error && !(cause instanceof z.ZodError)
          ? cause.message
          : "Вносът не успя.",
    };
  }
}
