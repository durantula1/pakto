"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";
import "@/lib/zod-messages";

import { getSessionUser } from "@/lib/auth/server";
import { bootstrapOrganization } from "@/modules/organizations/mutations";
import { captureCompanyEvent } from "@/lib/analytics/posthog-server";
import { getDatabase } from "@/db";
import { changeOrderRevisions, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole, requireTenantContext } from "@/lib/authz/tenant-context";
import { createUploadTicket, putFile, readFile, removeFiles } from "@/lib/storage";
import {
  LOGO_BUCKET, LOGO_MAX_BYTES, LOGO_TYPES, logoPathFor, logoPublicUrl, optimizeLogo, sniffLogoType, type LogoMimeType,
} from "@/modules/organizations/logo";
import { isLogoSize } from "@/modules/organizations/logo-box";

/** `ok`: the company exists; the form then opens /app. The Ads conversion is not this step. */
export type OnboardingState = { error?: string; ok?: boolean };

const onboardingSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  organizationName: z.string().trim().min(2).max(120),
  currency: z.literal("EUR").default("EUR"),
  profile: z.enum(["solo", "team", "contract", "legal"], "Избери как работи фирмата."),
});

export async function completeOnboardingAction(
  _state: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const parsed = onboardingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message };
  }

  const userId = (await getSessionUser())?.id;
  if (!userId) {
    return { error: "Сесията е изтекла. Влез отново." };
  }

  try {
    const organizationId = await bootstrapOrganization({ userId, ...parsed.data });
    captureCompanyEvent("organization_created", organizationId, { profile: parsed.data.profile });
  } catch {
    return { error: "Фирмата не беше създадена. Опитай отново." };
  }

  return { ok: true };
}

export async function updateOrganizationAction(formData: FormData) {
  const name = z.string().trim().min(2, "Името трябва да е поне 2 символа.").max(120).safeParse(formData.get("name"));
  if (!name.success) return { error: name.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ name: name.data, updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
}

export async function updateOrganizationPhoneAction(formData: FormData) {
  const phone = z.string().trim().max(30, "Най-много 30 символа.")
    .refine((value) => !value || (value.match(/\d/g)?.length ?? 0) >= 6, "Телефонът може да съдържа само цифри, интервали и „+“, поне 6 цифри.")
    .safeParse(formData.get("phone") ?? "");
  if (!phone.success) return { error: phone.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ phone: phone.data || null, updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
  // The portal reads the phone with the client's session.
  revalidatePath("/portal", "layout");
}

export async function updateDefaultTaxRateAction(formData: FormData) {
  const rate = z.enum(["20", "9", "0"], { error: "Избери ставка." }).safeParse(formData.get("taxRate"));
  if (!rate.success) return { error: rate.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ defaultTaxRate: Number(rate.data).toFixed(2), updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
}

export async function updateOfferValidityAction(formData: FormData) {
  const days = z.string().trim().regex(/^\d{1,3}$/, "Въведи цял брой дни, от 1 до 180.").transform(Number).pipe(z.number().min(1, "Поне 1 ден.").max(180, "Най-много 180 дни.")).safeParse(formData.get("offerValidityDays"));
  if (!days.success) return { error: days.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ offerValidityDays: days.data, updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
}

/** Which automatic emails the company's clients get (0 turns a reminder off). */
export async function updateClientRemindersAction(formData: FormData) {
  const parsed = z.object({
    nudge: z.coerce.number().int().min(0, "Избери от списъка.").max(14, "Най-много 14 дни."),
    warning: z.coerce.number().int().min(0, "Избери от списъка.").max(7, "Най-много 7 дни."),
    digest: z.enum(["on", "off"], "Избери от списъка."),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({
    clientNudgeAfterDays: parsed.data.nudge, clientExpiryWarningDays: parsed.data.warning,
    clientScheduleDigestEnabled: parsed.data.digest === "on", updatedAt: new Date(),
  }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app/settings/organization");
}

/**
 * How the company works with Pakto: how clients confirm, how much of the client portal is on, and
 * which modules show. Switching a module off hides it and stops its emails; its data stays.
 * Without the full portal the client has nowhere to approve, so the team records agreements.
 */
export async function updateWorkModesAction(formData: FormData) {
  const toggle = z.enum(["on", "off"], "Избери от списъка.");
  const parsed = z.object({
    approval: z.enum(["client", "staff"], "Избери от списъка."),
    portal: z.enum(["full", "view_only", "off"], "Избери от списъка."),
    tasks: toggle,
    catalog: toggle,
    finance: toggle,
    offers: toggle.default("on"),
    calendar: toggle.default("off"),
    digest: toggle.default("off"),
    vertical: z.enum(["general", "legal"]).optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  const { approval, portal } = parsed.data;
  await getDatabase().update(organizations).set({
    approvalMode: portal === "full" ? approval : "staff",
    portalMode: portal,
    tasksEnabled: parsed.data.tasks === "on",
    catalogEnabled: parsed.data.catalog === "on",
    financeEnabled: parsed.data.finance === "on",
    offersEnabled: parsed.data.offers === "on",
    calendarEnabled: parsed.data.calendar === "on",
    morningDigestEnabled: parsed.data.calendar === "on" && parsed.data.digest === "on",
    ...(parsed.data.vertical ? { vertical: parsed.data.vertical } : {}),
    updatedAt: new Date(),
  }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
}

/** How many days ahead a stage counts as "coming up" on the dashboard and in the stages list. */
export async function updateStageWarningAction(formData: FormData) {
  const parsed = z.object({
    days: z.coerce.number().int().min(1, "Избери от списъка.").max(30, "Най-много 30 дни."),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ stageWarningDays: parsed.data.days, updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app/settings/organization");
  revalidatePath("/app");
  revalidatePath("/app/work");
}

type LogoResult<T> = ({ ok: true } & T) | { ok: false; error: string };

function logoFailure(error: unknown): { ok: false; error: string } {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Файлът не може да се отвори." };
  return { ok: false, error: error instanceof Error ? error.message : "Логото не беше запазено. Опитай отново." };
}

const logoUploadSchema = z.object({
  mimeType: z.enum(Object.keys(LOGO_TYPES) as [LogoMimeType, ...LogoMimeType[]], { error: "Позволени са SVG, PNG, JPG и WebP." }),
  byteSize: z.number().int().positive().max(LOGO_MAX_BYTES, "Файлът е над 5 MB."),
});

/** Step 1: a short-lived upload ticket; the browser sends the original to /api/uploads. */
export async function createLogoUploadAction(input: z.input<typeof logoUploadSchema>): Promise<LogoResult<{ path: string; token: string }>> {
  try {
    const data = logoUploadSchema.parse(input);
    const context = await requireTenantContext();
    requireRole(context, ["owner"]);
    const path = `${context.organizationId}/incoming/${randomUUID()}.${LOGO_TYPES[data.mimeType]}`;
    return { ok: true, path, token: createUploadTicket({ bucket: LOGO_BUCKET, path, maxBytes: LOGO_MAX_BYTES }) };
  } catch (error) {
    return logoFailure(error);
  }
}

/** Step 2: optimize what landed in storage into one PNG, keep that, and drop the original. */
export async function confirmLogoAction(input: { path: string }): Promise<LogoResult<{ url: string; originalBytes: number; optimizedBytes: number; width: number; height: number }>> {
  let incoming: string | null = null;
  try {
    const { path } = z.object({ path: z.string().min(1).max(300) }).parse(input);
    const context = await requireTenantContext();
    requireRole(context, ["owner"]);
    if (!path.startsWith(`${context.organizationId}/incoming/`)) throw new Error("Файлът не може да се отвори.");
    incoming = path;
    const stored = await readFile(LOGO_BUCKET, path);
    if (!stored) throw new Error("Файлът не е качен докрай. Опитай отново.");
    const bytes = new Uint8Array(stored);
    if (bytes.byteLength > LOGO_MAX_BYTES) throw new Error("Файлът е над 5 MB.");
    const mimeType = sniffLogoType(bytes);
    if (!mimeType) throw new Error("Позволени са SVG, PNG, JPG и WebP.");
    const logo = await optimizeLogo(bytes, mimeType);
    const storagePath = logoPathFor(context.organizationId, logo);
    // Content-addressed: the same logo uploaded again lands on the same name with the same bytes.
    await putFile(LOGO_BUCKET, storagePath, logo.png, { overwrite: true })
      .catch(() => { throw new Error("Логото не беше запазено. Опитай отново."); });
    const [previous] = await getDatabase().select({ path: organizations.logoStoragePath }).from(organizations)
      .where(eq(organizations.id, context.organizationId)).limit(1);
    await getDatabase().update(organizations).set({ logoStoragePath: storagePath, updatedAt: new Date() })
      .where(eq(organizations.id, context.organizationId));
    if (previous?.path && previous.path !== storagePath) await removeUnusedLogo(context.organizationId, previous.path);
    revalidatePath("/app", "layout");
    revalidatePath("/portal", "layout");
    return { ok: true, url: logoPublicUrl(storagePath)!, originalBytes: bytes.byteLength, optimizedBytes: logo.png.byteLength, width: logo.width, height: logo.height };
  } catch (error) {
    return logoFailure(error);
  } finally {
    if (incoming) await removeFiles(LOGO_BUCKET, [incoming]).catch(() => undefined);
  }
}

export async function removeLogoAction(): Promise<LogoResult<object>> {
  try {
    const context = await requireTenantContext();
    requireRole(context, ["owner"]);
    const [previous] = await getDatabase().select({ path: organizations.logoStoragePath }).from(organizations)
      .where(eq(organizations.id, context.organizationId)).limit(1);
    await getDatabase().update(organizations).set({ logoStoragePath: null, updatedAt: new Date() })
      .where(eq(organizations.id, context.organizationId));
    if (previous?.path) await removeUnusedLogo(context.organizationId, previous.path);
    revalidatePath("/app", "layout");
    revalidatePath("/portal", "layout");
    return { ok: true };
  } catch (error) {
    return logoFailure(error);
  }
}

/** Sent versions keep the logo they were sent with, so a file is deleted only when none of them points to it. */
async function removeUnusedLogo(organizationId: string, path: string) {
  if (!path.startsWith(`${organizationId}/`)) return;
  // The path already carries the organization id, so it identifies this company's file on its own.
  const [used] = await getDatabase().select({ id: changeOrderRevisions.id }).from(changeOrderRevisions)
    .where(eq(changeOrderRevisions.logoStoragePath, path)).limit(1);
  if (!used) await removeFiles(LOGO_BUCKET, [path]).catch(() => undefined);
}

export async function updateLogoSizeAction(formData: FormData) {
  const size = formData.get("logoSize");
  if (!isLogoSize(size)) return { error: "Избери размер." };
  const context = await requireTenantContext();
  requireRole(context, ["owner"]);
  await getDatabase().update(organizations).set({ logoSize: size, updatedAt: new Date() }).where(eq(organizations.id, context.organizationId));
  revalidatePath("/app", "layout");
  revalidatePath("/portal", "layout");
}
