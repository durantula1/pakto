"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { outreachCampaigns, outreachRecipients } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requirePlatformAdmin } from "@/modules/platform-admin/access";
import { checkMailbox } from "./mailbox";
import { pauseCampaign } from "./send";

const idSchema = z.uuid();

function refresh() {
  revalidatePath("/app/admin/outreach");
}

export async function startOutreachAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const id = idSchema.parse(formData.get("campaignId"));
    await getDatabase()
      .update(outreachCampaigns)
      .set({
        status: "running",
        stopReason: null,
        startAfter: null,
        updatedAt: new Date(),
      })
      .where(eq(outreachCampaigns.id, id));
    refresh();
  }, "Кампанията не беше пусната.");
}

export async function pauseOutreachAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    await pauseCampaign(idSchema.parse(formData.get("campaignId")), null);
    refresh();
  }, "Кампанията не беше спряна.");
}

const settingsSchema = z
  .object({
    campaignId: idSchema,
    dailyLimit: z.coerce
      .number()
      .int()
      .min(1, "Дневният лимит е поне 1.")
      .max(3000, "Дневният лимит е най-много 3000."),
    windowStartHour: z.coerce.number().int().min(0).max(23),
    windowEndHour: z.coerce.number().int().min(1).max(24),
    subject: z.string().trim().min(3, "Въведи тема.").max(200),
    body: z.string().trim().min(20, "Въведи текст на писмото.").max(10_000),
  })
  .refine((value) => value.windowEndHour > value.windowStartHour, {
    message: "Краят на прозореца трябва да е след началото.",
  });

export async function saveOutreachSettingsAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const { campaignId, ...values } = settingsSchema.parse(
      Object.fromEntries(formData),
    );
    await getDatabase()
      .update(outreachCampaigns)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(outreachCampaigns.id, campaignId));
    refresh();
  }, "Настройките не бяха запазени.");
}

export async function checkOutreachMailboxAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const result = await checkMailbox(
      idSchema.parse(formData.get("campaignId")),
    );
    refresh();
    if (!result.ok) throw new Error(result.error);
  }, "Пощата не беше проверена.");
}

/** Reads one CSV line with "quoted, fields". */
function splitCsvLine(line: string) {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      fields.push(field);
      field = "";
    } else field += char;
  }
  fields.push(field);
  return fields;
}

const importableStatuses = new Set([
  "pending",
  "sent",
  "bounced",
  "unsub",
  "skipped_invalid",
]);

/**
 * Imports `name,email,status,sent_date` (the list's own columns). Statuses are kept, so addresses that already got the
 * letter are not written to again. Addresses already in the campaign are left as they are.
 */
export async function importOutreachRecipientsAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const campaignId = idSchema.parse(formData.get("campaignId"));
    const file = formData.get("file");
    if (!(file instanceof File) || !file.size)
      throw new Error("Избери CSV файл.");
    const lines = (await file.text())
      .replace(/^﻿/, "")
      .split(/\r?\n/)
      .filter((line) => line.trim());
    const header = splitCsvLine(lines[0] ?? "").map((cell) =>
      cell.trim().toLowerCase(),
    );
    const column = (name: string) => header.indexOf(name);
    if (column("email") < 0)
      throw new Error(
        "Първият ред трябва да има колона „email“ (name,email,status,sent_date).",
      );

    const db = getDatabase();
    const [{ next }] = await db
      .select({
        next: sql<number>`coalesce(max(${outreachRecipients.position}), 0)::int`,
      })
      .from(outreachRecipients)
      .where(eq(outreachRecipients.campaignId, campaignId));
    let position = next ?? 0;
    const seen = new Set<string>();
    const rows: (typeof outreachRecipients.$inferInsert)[] = [];
    for (const line of lines.slice(1)) {
      const cells = splitCsvLine(line);
      const email = (cells[column("email")] ?? "").trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      seen.add(email);
      const rawStatus = (cells[column("status")] ?? "").trim();
      const status = importableStatuses.has(rawStatus)
        ? (rawStatus as
            "pending" | "sent" | "bounced" | "unsub" | "skipped_invalid")
        : "pending";
      const date = (cells[column("sent_date")] ?? "").trim();
      const sentAt =
        status !== "pending" && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? new Date(`${date}T12:00:00+02:00`)
          : null;
      position += 1;
      rows.push({
        campaignId,
        position,
        name: (cells[column("name")] ?? "").trim(),
        email,
        status,
        sentAt,
      });
    }
    for (let i = 0; i < rows.length; i += 1000)
      await db
        .insert(outreachRecipients)
        .values(rows.slice(i, i + 1000))
        .onConflictDoNothing();
    refresh();
  }, "Списъкът не беше качен.");
}
