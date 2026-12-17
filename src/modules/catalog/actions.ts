"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { catalogItems, changeOrderLineItems, changeOrderRevisions, changeOrders, offerTemplates } from "@/db/schema";
import { requirePermission, requireProjectCapability } from "@/lib/authz/project-access";
import { requireModule, requireTenantContext } from "@/lib/authz/tenant-context";
import { canonicalCategory, categoryKey } from "@/modules/catalog/categories";
import { acknowledgeOfferCosts, afterCostsChanged, seesCosts, type CostChange } from "@/modules/catalog/costs";

export type CatalogState = { error?: string; ok?: number; imported?: number };

const decimal = (value: unknown) => typeof value === "string" ? value.replace(/\s/g, "").replace(",", ".") : value;
/** Purchase price: empty clears it. */
const costField = z.preprocess((value) => value === "" || value === undefined || value === null ? null : decimal(value), z.coerce.number({ error: "Цената на покупка трябва да е число." }).min(0, "Цената на покупка не може да е отрицателна.").max(999999999).nullable());
const codeField = z.string().trim().max(60, "Кодът е твърде дълъг.").optional();
const codeTaken = "Този код вече е на друг материал в каталога.";
const isCodeConflict = (cause: unknown) => String((cause as { cause?: { constraint_name?: string } })?.cause?.constraint_name ?? (cause as { constraint_name?: string })?.constraint_name ?? "").includes("catalog_items_org_code_uidx");
const toCost = (value: string | null) => value === null ? null : Number(value);

const price = z.coerce.number({ error: "Цената трябва да е число." }).min(0, "Цената не може да е отрицателна.").max(999999999);
const itemSchema = z.object({
  name: z.string().trim().min(2, "Името е твърде кратко.").max(300),
  unit: z.string().trim().max(20).optional(),
  unitPrice: z.preprocess((value) => typeof value === "string" ? value.replace(",", ".") : value, price),
  category: z.string().trim().max(80).optional(),
  code: codeField,
  unitCost: costField.optional(),
});

async function catalogEditor() {
  const context = await requireTenantContext();
  requireModule(context, "catalog");
  await requirePermission(context, "offers.edit");
  return context;
}

/** Category names in use, so saves and imports reuse their spelling. */
async function usedCategories(organizationId: string) {
  const rows = await getDatabase().selectDistinct({ category: catalogItems.category }).from(catalogItems)
    .where(and(eq(catalogItems.organizationId, organizationId), isNull(catalogItems.archivedAt)));
  return rows.map((row) => row.category);
}

function done() {
  revalidatePath("/app/catalog");
  revalidatePath("/app/offers/new");
}

export async function saveCatalogItemAction(_: CatalogState, formData: FormData): Promise<CatalogState> {
  const parsed = itemSchema.extend({ id: z.union([z.literal(""), z.uuid()]).optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    const context = await catalogEditor();
    const values: Partial<typeof catalogItems.$inferInsert> & { name: string; unitPrice: string } = { name: parsed.data.name, unit: parsed.data.unit || null, unitPrice: parsed.data.unitPrice.toFixed(2), category: canonicalCategory(parsed.data.category, await usedCategories(context.organizationId)) };
    // Fields the form did not send stay as they are (the "В каталога" button in an offer sends name, unit and price only).
    if (formData.has("code")) values.code = parsed.data.code || null;
    const setsCost = formData.has("unitCost") && seesCosts(context);
    const db = getDatabase();
    let id = parsed.data.id || null;
    if (!id) {
      // Saving the same name again updates its price instead of creating a twin.
      const [existing] = await db.select({ id: catalogItems.id }).from(catalogItems)
        .where(and(eq(catalogItems.organizationId, context.organizationId), isNull(catalogItems.archivedAt), sql`lower(${catalogItems.name}) = lower(${values.name})`)).limit(1);
      id = existing?.id ?? null;
    }
    const [before] = id ? await db.select({ unitCost: catalogItems.unitCost }).from(catalogItems).where(and(eq(catalogItems.id, id), eq(catalogItems.organizationId, context.organizationId))).limit(1) : [];
    const cost = setsCost ? parsed.data.unitCost ?? null : undefined;
    if (cost !== undefined) {
      values.unitCost = cost === null ? null : cost.toFixed(2);
      if (toCost(before?.unitCost ?? null) !== cost) values.costUpdatedAt = new Date();
    }
    if (id) {
      await db.update(catalogItems).set({ ...values, updatedAt: new Date() })
        .where(and(eq(catalogItems.id, id), eq(catalogItems.organizationId, context.organizationId)));
    } else {
      [{ id }] = await db.insert(catalogItems).values({ ...values, organizationId: context.organizationId, createdBy: context.userId }).returning({ id: catalogItems.id });
    }
    if (cost !== undefined && id) await afterCostsChanged(context, [{ id, name: values.name, before: toCost(before?.unitCost ?? null), after: cost }]);
    done();
    return { ok: Date.now() };
  } catch (cause) {
    if (isCodeConflict(cause)) return { error: codeTaken };
    return { error: cause instanceof Error ? cause.message : "Не беше запазено." };
  }
}

export async function archiveCatalogItemAction(formData: FormData) {
  const { id } = z.object({ id: z.uuid() }).parse(Object.fromEntries(formData));
  try {
    const context = await catalogEditor();
    await getDatabase().update(catalogItems).set({ archivedAt: new Date() }).where(and(eq(catalogItems.id, id), eq(catalogItems.organizationId, context.organizationId)));
    done();
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Не беше премахнато." };
  }
}

/** Renames a category on every active item; a name that already exists merges the two. */
export async function renameCatalogCategoryAction(formData: FormData): Promise<CatalogState & { merged?: boolean }> {
  const parsed = z.object({ from: z.string().trim().min(1), to: z.string().trim().min(1, "Въведи име на категорията.").max(80) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    const context = await catalogEditor();
    const fromKey = categoryKey(parsed.data.from);
    const rows = await getDatabase().select({ id: catalogItems.id, category: catalogItems.category }).from(catalogItems)
      .where(and(eq(catalogItems.organizationId, context.organizationId), isNull(catalogItems.archivedAt)));
    const ids = rows.filter((row) => categoryKey(row.category) === fromKey).map((row) => row.id);
    if (!ids.length) return { error: "Категорията вече я няма." };
    const others = rows.filter((row) => categoryKey(row.category) !== fromKey).map((row) => row.category);
    const to = canonicalCategory(parsed.data.to, others)!;
    await getDatabase().update(catalogItems).set({ category: to, updatedAt: new Date() })
      .where(and(eq(catalogItems.organizationId, context.organizationId), inArray(catalogItems.id, ids)));
    done();
    return { ok: Date.now(), merged: others.some((name) => categoryKey(name) === categoryKey(to)) };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Категорията не беше преименувана." };
  }
}

/**
 * One item per line: `име; мярка; цена; категория; код; купуваш за` (the last two are optional).
 * Comma or tab also work as separators; a header row is skipped.
 */
export async function importCatalogAction(_: CatalogState, formData: FormData): Promise<CatalogState> {
  const text = String(formData.get("csv") ?? "");
  if (!text.trim()) return { error: "Постави редове или избери файл." };
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 500) return { error: "Най-много 500 реда наведнъж." };
  const separator = lines[0]!.includes(";") ? ";" : lines[0]!.includes("\t") ? "\t" : ",";
  const rows: Array<z.infer<typeof itemSchema>> = [];
  for (const [index, line] of lines.entries()) {
    const [name, unit, unitPrice, category, code, unitCost] = line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const parsed = itemSchema.safeParse({ name, unit, unitPrice, category, code: code || undefined, unitCost: unitCost || undefined });
    if (!parsed.success) {
      if (index === 0) continue; // header row
      return { error: `Ред ${index + 1}: ${parsed.error.issues[0]?.message}` };
    }
    rows.push(parsed.data);
  }
  if (!rows.length) return { error: "Няма валидни редове." };
  try {
    const context = await catalogEditor();
    const withCosts = seesCosts(context);
    const categories = await usedCategories(context.organizationId);
    const changes: CostChange[] = [];
    await getDatabase().transaction(async (tx) => {
      for (const row of rows) {
        const category = canonicalCategory(row.category, categories);
        if (category) categories.push(category);
        const values: Partial<typeof catalogItems.$inferInsert> & { name: string; unitPrice: string } = { name: row.name, unit: row.unit || null, unitPrice: row.unitPrice.toFixed(2), category };
        // Empty optional columns leave what is stored.
        if (row.code) values.code = row.code;
        const cost = withCosts && row.unitCost !== undefined && row.unitCost !== null ? row.unitCost : null;
        const [existing] = await tx.select({ id: catalogItems.id, unitCost: catalogItems.unitCost }).from(catalogItems)
          .where(and(eq(catalogItems.organizationId, context.organizationId), isNull(catalogItems.archivedAt), sql`lower(${catalogItems.name}) = lower(${row.name})`)).limit(1);
        if (cost !== null) {
          values.unitCost = cost.toFixed(2);
          if (toCost(existing?.unitCost ?? null) !== cost) values.costUpdatedAt = new Date();
        }
        let id = existing?.id;
        if (existing) await tx.update(catalogItems).set({ ...values, updatedAt: new Date() }).where(eq(catalogItems.id, existing.id));
        else [{ id }] = await tx.insert(catalogItems).values({ ...values, organizationId: context.organizationId, createdBy: context.userId }).returning({ id: catalogItems.id });
        if (cost !== null && id && toCost(existing?.unitCost ?? null) !== cost) changes.push({ id, name: row.name, before: toCost(existing?.unitCost ?? null), after: cost });
      }
    });
    if (changes.length) await afterCostsChanged(context, changes);
    done();
    return { ok: Date.now(), imported: rows.length };
  } catch (cause) {
    if (isCodeConflict(cause)) return { error: `${codeTaken} Провери колоната с кодовете.` };
    return { error: cause instanceof Error ? cause.message : "Импортът не беше завършен." };
  }
}

/** Saves the current version of an offer (scope, lines, VAT, client note) as a reusable template. */
export async function saveTemplateFromOfferAction(_: CatalogState, formData: FormData): Promise<CatalogState> {
  const parsed = z.object({ changeOrderId: z.uuid(), name: z.string().trim().min(2, "Дай име на шаблона.").max(120) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    const context = await requireTenantContext();
    requireModule(context, "catalog");
    const db = getDatabase();
    const [offer] = await db.select({ projectId: changeOrders.projectId, revisionId: changeOrderRevisions.id, title: changeOrderRevisions.title, description: changeOrderRevisions.description, clientNote: changeOrderRevisions.clientNote, taxRate: changeOrderRevisions.taxRate })
      .from(changeOrders).innerJoin(changeOrderRevisions, eq(changeOrderRevisions.id, changeOrders.currentRevisionId))
      .where(and(eq(changeOrders.id, parsed.data.changeOrderId), eq(changeOrders.organizationId, context.organizationId), eq(changeOrders.documentKind, "offer"))).limit(1);
    if (!offer) return { error: "Офертата не е намерена." };
    await requireProjectCapability(context, offer.projectId, "offer");
    const lines = await db.select().from(changeOrderLineItems).where(eq(changeOrderLineItems.revisionId, offer.revisionId)).orderBy(changeOrderLineItems.position);
    await db.insert(offerTemplates).values({
      organizationId: context.organizationId, name: parsed.data.name, title: offer.title, description: offer.description, clientNote: offer.clientNote, taxRate: offer.taxRate,
      lines: lines.map((line) => ({ description: line.description, quantity: Number(line.quantity), unit: line.unit ?? "", unitPrice: Number(line.unitPrice) })),
      createdBy: context.userId,
    });
    done();
    return { ok: Date.now() };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Шаблонът не беше запазен." };
  }
}

export async function archiveTemplateAction(formData: FormData) {
  const { id } = z.object({ id: z.uuid() }).parse(Object.fromEntries(formData));
  try {
    const context = await catalogEditor();
    await getDatabase().update(offerTemplates).set({ archivedAt: new Date() }).where(and(eq(offerTemplates.id, id), eq(offerTemplates.organizationId, context.organizationId)));
    done();
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Шаблонът не беше премахнат." };
  }
}

/* ---------- New prices from a supplier ---------- */

export type PriceRow = { line: number; key: string; id: string; name: string; unit: string | null; costBefore: number | null; costAfter: number; priceBefore: number; priceAfter: number | null };
export type PriceListState = { error?: string; rows?: PriceRow[]; missing?: Array<{ line: number; key: string }>; applied?: number; ok?: number };

/**
 * A supplier's price list, one line each: `код или име; нова цена на покупка; нова продажна цена`
 * (the last is optional). Semicolon, tab or comma; a header row is skipped.
 */
async function readPriceList(organizationId: string, text: string): Promise<PriceListState> {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return { error: "Постави редове или избери файл." };
  if (lines.length > 2000) return { error: "Най-много 2000 реда наведнъж." };
  const separator = lines[0]!.includes(";") ? ";" : lines[0]!.includes("\t") ? "\t" : ",";
  const items = await getDatabase().select({ id: catalogItems.id, name: catalogItems.name, unit: catalogItems.unit, code: catalogItems.code, unitCost: catalogItems.unitCost, unitPrice: catalogItems.unitPrice })
    .from(catalogItems).where(and(eq(catalogItems.organizationId, organizationId), isNull(catalogItems.archivedAt)));
  const byCode = new Map(items.filter((item) => item.code).map((item) => [item.code!.trim().toLocaleLowerCase("bg-BG"), item]));
  const byName = new Map(items.map((item) => [item.name.trim().toLocaleLowerCase("bg-BG"), item]));
  const rows = new Map<string, PriceRow>();
  const missing: Array<{ line: number; key: string }> = [];
  for (const [index, line] of lines.entries()) {
    const [key = "", cost = "", sale = ""] = line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const parsedCost = costField.safeParse(cost);
    const parsedSale = costField.safeParse(sale);
    if (!key || !parsedCost.success || parsedCost.data === null) {
      if (index === 0) continue; // header row
      return { error: `Ред ${index + 1}: ${!key ? "липсва код или име." : parsedCost.success ? "липсва цена на покупка." : parsedCost.error.issues[0]?.message}` };
    }
    if (!parsedSale.success) return { error: `Ред ${index + 1}: продажната цена трябва да е число.` };
    const needle = key.toLocaleLowerCase("bg-BG");
    const item = byCode.get(needle) ?? byName.get(needle);
    if (!item) { missing.push({ line: index + 1, key }); continue; }
    rows.set(item.id, {
      line: index + 1, key, id: item.id, name: item.name, unit: item.unit,
      costBefore: toCost(item.unitCost), costAfter: parsedCost.data, priceBefore: Number(item.unitPrice), priceAfter: parsedSale.data,
    });
  }
  return { rows: [...rows.values()], missing };
}

async function priceListEditor() {
  const context = await catalogEditor();
  if (!seesCosts(context)) throw new Error("Цените на покупка вижда само собственикът и хората с достъп до Финанси.");
  return context;
}

/** First step: what the list would change. Nothing is saved. */
export async function previewPriceListAction(_: PriceListState, formData: FormData): Promise<PriceListState> {
  try {
    const context = await priceListEditor();
    return await readPriceList(context.organizationId, String(formData.get("csv") ?? ""));
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Файлът не беше прочетен." };
  }
}

/** Second step: saves the new purchase (and sale) prices of the matched items. */
export async function applyPriceListAction(_: PriceListState, formData: FormData): Promise<PriceListState> {
  try {
    const context = await priceListEditor();
    const read = await readPriceList(context.organizationId, String(formData.get("csv") ?? ""));
    if (read.error || !read.rows) return read;
    const changes: CostChange[] = [];
    const now = new Date();
    await getDatabase().transaction(async (tx) => {
      for (const row of read.rows!) {
        const costChanged = row.costBefore !== row.costAfter;
        const priceChanged = row.priceAfter !== null && row.priceAfter !== row.priceBefore;
        if (!costChanged && !priceChanged) continue;
        await tx.update(catalogItems).set({
          ...(costChanged ? { unitCost: row.costAfter.toFixed(2), costUpdatedAt: now } : {}),
          ...(priceChanged ? { unitPrice: row.priceAfter!.toFixed(2) } : {}),
          updatedAt: now,
        }).where(and(eq(catalogItems.id, row.id), eq(catalogItems.organizationId, context.organizationId)));
        if (costChanged) changes.push({ id: row.id, name: row.name, before: row.costBefore, after: row.costAfter });
      }
    });
    if (changes.length) await afterCostsChanged(context, changes);
    done();
    revalidatePath("/app");
    return { ok: Date.now(), applied: changes.length };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Цените не бяха запазени." };
  }
}

/** "Остави я така" on an offer: today's purchase prices are accepted for it. */
export async function acknowledgeOfferCostsAction(formData: FormData) {
  const parsed = z.object({ changeOrderId: z.uuid(), revisionId: z.coerce.number().int().positive() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Офертата не е намерена." };
  try {
    const context = await requireTenantContext();
    if (!seesCosts(context)) return { error: "Ролята ти не включва това." };
    const [offer] = await getDatabase().select({ projectId: changeOrders.projectId }).from(changeOrders)
      .innerJoin(changeOrderRevisions, eq(changeOrderRevisions.changeOrderId, changeOrders.id))
      .where(and(eq(changeOrders.id, parsed.data.changeOrderId), eq(changeOrders.organizationId, context.organizationId), eq(changeOrderRevisions.id, parsed.data.revisionId))).limit(1);
    if (!offer) return { error: "Офертата не е намерена." };
    await requireProjectCapability(context, offer.projectId, "view");
    await acknowledgeOfferCosts(context.organizationId, parsed.data.revisionId);
    revalidatePath(`/app/offers/${parsed.data.changeOrderId}`);
    revalidatePath("/app");
    return { ok: Date.now() };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Не беше запазено." };
  }
}
