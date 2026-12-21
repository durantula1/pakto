"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import {
  caseDetails,
  caseProceedings,
  clients,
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

const MAX_ROWS = 500;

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
});
export type ImportRow = z.input<typeof rowSchema>;

export type ImportCheck = {
  /** One entry per row, in the order sent. */
  rows: {
    status: "new" | "duplicate" | "error";
    message: string | null;
    /** The client is already on file (same ЕИК, email, phone or name). */
    existingClient: boolean;
    kind: CaseKind;
  }[];
  error?: string;
};

/** "Гражданско", "търговско дело", "консултация" and the like, as a lawyer would type them. */
function kindOf(text: string): CaseKind {
  const value = text.toLowerCase();
  if (value.includes("консулт") || value.includes("съвет")) return "advice";
  if (value === "анд" || (value.includes("админ") && value.includes("наказ")))
    return "admin_penal";
  if (value.includes("наказ")) return "criminal";
  if (value.includes("админ")) return "administrative";
  if (value.includes("търг") || value.includes("несъстоят"))
    return "commercial";
  if (value.includes("изпълн") || value.includes("чси")) return "enforcement";
  return "civil";
}

const key = (value: string) => value.toLowerCase().replace(/\s+/g, "");

/** Everything the firm already has, to match clients and skip cases that are already in Pakto. */
async function existingData(organizationId: string) {
  const db = getDatabase();
  const [clientRows, proceedingRows, projectRows] = await Promise.all([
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
      .select({ caseNumber: caseProceedings.caseNumber })
      .from(caseProceedings)
      .where(eq(caseProceedings.organizationId, organizationId)),
    db
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.organizationId, organizationId)),
  ]);
  return {
    clients: clientRows,
    numbers: new Set(
      proceedingRows
        .map((row) => (row.caseNumber ? key(row.caseNumber) : ""))
        .filter(Boolean),
    ),
    names: new Set(projectRows.map((row) => key(row.name))),
  };
}

type Existing = Awaited<ReturnType<typeof existingData>>;

function findClient(existing: Existing, row: z.output<typeof rowSchema>) {
  const eik = row.eik ? normalizeEik(row.eik) : "";
  const email = row.email.toLowerCase();
  const phone = normalizePhone(row.phone);
  if (eik || email || phone)
    return (
      existing.clients.find(
        (client) =>
          (eik && client.eik === eik) ||
          (email && client.email?.toLowerCase() === email) ||
          (phone && normalizePhone(client.phone) === phone),
      ) ?? null
    );
  // Only a name: the same client only when exactly one has that name, never a guess between two.
  const named = existing.clients.filter(
    (client) => row.client && key(client.name) === key(row.client),
  );
  return named.length === 1 ? named[0]! : null;
}

function checkRow(
  row: z.output<typeof rowSchema>,
  existing: Existing,
  seen: Set<string>,
) {
  const kind = kindOf(row.kind);
  const existingClient = Boolean(findClient(existing, row));
  const base = { existingClient, kind };
  if (!row.client || row.client.length < 2)
    return { ...base, status: "error" as const, message: "Няма клиент." };
  if (row.email && !z.email().safeParse(row.email).success)
    return {
      ...base,
      status: "error" as const,
      message: "Имейлът не е верен.",
    };
  if (row.eik && !isValidEik(normalizeEik(row.eik)))
    return { ...base, status: "error" as const, message: "ЕИК не е верен." };
  const number = row.caseNumber ? key(row.caseNumber) : "";
  const name = key(caseName(row));
  if (number && (existing.numbers.has(number) || seen.has(`n:${number}`)))
    return {
      ...base,
      status: "duplicate" as const,
      message: existing.numbers.has(number)
        ? "Дело с този номер вече е в Pakto."
        : "Повтаря номера от ред по-горе.",
    };
  if (!number && (existing.names.has(name) || seen.has(`p:${name}`)))
    return {
      ...base,
      status: "duplicate" as const,
      message: existing.names.has(name)
        ? "Дело с това име вече е в Pakto."
        : "Повтаря ред по-горе.",
    };
  if (number) seen.add(`n:${number}`);
  else seen.add(`p:${name}`);
  return { ...base, status: "new" as const, message: null };
}

/** A row without a case name is named after the client and the number. */
function caseName(row: z.output<typeof rowSchema>) {
  return (
    row.name || [row.client, row.caseNumber].filter(Boolean).join(" · ")
  ).slice(0, 160);
}

async function prepare(input: unknown) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal")
    throw new Error("Вносът на дела е за адвокатски кантори.");
  await requirePermission(context, "projects.create");
  const rows = z.array(rowSchema).max(MAX_ROWS).parse(input);
  const existing = await existingData(context.organizationId);
  const seen = new Set<string>();
  const checks = rows.map((row) => checkRow(row, existing, seen));
  return { context, rows, existing, checks };
}

/** Step 2: what would happen with each row, without saving anything. */
export async function checkCaseImportAction(
  input: ImportRow[],
): Promise<ImportCheck> {
  try {
    const { checks } = await prepare(input);
    return { rows: checks };
  } catch (cause) {
    if (cause instanceof z.ZodError)
      return {
        rows: [],
        error: `Може да внесеш до ${MAX_ROWS} реда наведнъж.`,
      };
    return {
      rows: [],
      error: cause instanceof Error ? cause.message : "Проверката не успя.",
    };
  }
}

/**
 * Step 3: creates a case (client, case, first proceeding) for every new row. Nothing is sent to
 * anyone: no client email and no portal link. Duplicates and rows with errors are skipped.
 */
export async function importCasesAction(
  input: ImportRow[],
): Promise<{ created?: number; skipped?: number; error?: string }> {
  try {
    const { context, rows, existing, checks } = await prepare(input);
    const db = getDatabase();
    let created = 0;
    for (const [index, row] of rows.entries()) {
      const check = checks[index]!;
      if (check.status !== "new") continue;
      const known = findClient(existing, row);
      const eik = row.eik ? normalizeEik(row.eik) : null;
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
        // The next rows of the same client find this one.
        if (!known) existing.clients.push({ id: clientId, ...contact, eik });
        const [project] = await tx
          .insert(projects)
          .values({
            organizationId: context.organizationId,
            clientId,
            name: caseName(row),
            siteAddress: row.court,
            reference: row.reference || null,
            createdBy: context.userId,
          })
          .returning({ id: projects.id });
        await tx.insert(caseDetails).values({
          projectId: project!.id,
          organizationId: context.organizationId,
          caseKind: check.kind,
        });
        if (check.kind !== "advice" || row.court || row.caseNumber)
          await tx.insert(caseProceedings).values({
            organizationId: context.organizationId,
            projectId: project!.id,
            position: 1,
            instance: check.kind === "enforcement" ? "enforcement" : "first",
            court: row.court || null,
            caseNumber: row.caseNumber || null,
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
          metadata: { projectName: caseName(row), imported: true },
        });
      });
      created++;
    }
    revalidatePath("/app/projects");
    revalidatePath("/app/clients");
    revalidatePath("/app");
    return { created, skipped: rows.length - created };
  } catch (cause) {
    console.error("[case-import]", cause);
    return {
      error:
        cause instanceof Error && !(cause instanceof z.ZodError)
          ? cause.message
          : "Вносът не успя.",
    };
  }
}
