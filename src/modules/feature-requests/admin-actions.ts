"use server";

import { eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { featureRequestEvents, featureRequests } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { requirePlatformAdmin } from "@/modules/platform-admin/access";
import { featureRequestStatuses, PROMISE_DAYS } from "./labels";
import { notifyRequestChange } from "./notify";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

const updateSchema = z.object({
  requestId: z.uuid(),
  status: z.enum(featureRequestStatuses),
  dueOn: z
    .union([z.literal(""), z.iso.date("Невалидна дата.")])
    .transform((value) => value || null),
  reply: optionalText(2000),
  internalNote: optionalText(2000),
  releaseTitle: optionalText(120),
  releaseWhere: optionalText(300),
  releasePrivate: z.boolean(),
});

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The admin's one form per request: status, due date, the answer the company sees, the release text and
 * a private note. A primary request carries its status, date, answer and release text over to the requests
 * merged into it, and every company involved is notified once.
 */
export async function updateFeatureRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const input = updateSchema.parse({
      ...Object.fromEntries(
        [
          "requestId",
          "status",
          "dueOn",
          "reply",
          "internalNote",
          "releaseTitle",
          "releaseWhere",
        ].map((key) => [key, String(formData.get(key) ?? "")]),
      ),
      releasePrivate: formData.get("releasePrivate") === "on",
    });

    const db = getDatabase();
    await db.transaction(async (tx) => {
      const [primary] = await tx
        .select()
        .from(featureRequests)
        .where(eq(featureRequests.id, input.requestId))
        .limit(1)
        .for("update");
      if (!primary) throw new Error("Заявката не е намерена.");
      if (primary.mergedIntoId)
        throw new Error(
          "Тази заявка е свързана с друга. Промени основната заявка.",
        );

      const now = new Date();
      const dueOn =
        input.status === "planned" || input.status === "in_progress"
          ? (input.dueOn ??
            primary.dueOn ??
            addDays(sofiaTodayIso(), PROMISE_DAYS))
          : input.status === "released" || input.status === "declined"
            ? primary.dueOn
            : input.dueOn;

      const group = await tx
        .select()
        .from(featureRequests)
        .where(
          or(
            eq(featureRequests.id, primary.id),
            eq(featureRequests.mergedIntoId, primary.id),
          ),
        );
      for (const request of group) {
        const statusChanged = request.status !== input.status;
        const replyChanged = (request.reply ?? null) !== input.reply;
        const dueChanged = (request.dueOn ?? null) !== dueOn;
        const visibleChange = statusChanged || replyChanged || dueChanged;
        await tx
          .update(featureRequests)
          .set({
            status: input.status,
            dueOn,
            reply: input.reply,
            repliedAt: replyChanged
              ? input.reply
                ? now
                : null
              : request.repliedAt,
            releaseTitle: input.releaseTitle,
            releaseWhere: input.releaseWhere,
            releasePrivate: input.releasePrivate,
            releasedAt:
              input.status === "released" ? (request.releasedAt ?? now) : null,
            ...(request.id === primary.id
              ? { internalNote: input.internalNote }
              : {}),
            // Only what the company sees lights the blue dot; a private note or release text does not.
            ...(visibleChange ? { updatedAt: now } : {}),
          })
          .where(eq(featureRequests.id, request.id));
        if (statusChanged)
          await tx
            .insert(featureRequestEvents)
            .values({ requestId: request.id, status: input.status });
        await notifyRequestChange(tx, {
          organizationId: request.organizationId,
          requestId: request.id,
          title: request.title,
          status: input.status,
          statusChanged,
          replyChanged: replyChanged && Boolean(input.reply),
          dueOn,
          releaseTitle: input.releaseTitle,
          releaseWhere: input.releaseWhere,
        });
      }
    });
    revalidatePath("/app/admin/requests", "layout");
    revalidatePath("/app/requests", "layout");
  }, "Промените не бяха запазени.");
}

const mergeSchema = z.object({
  requestId: z.uuid(),
  targetId: z.uuid("Избери основната заявка."),
});

/**
 * Ties a request to another company's request about the same thing. The merged one takes the primary's
 * status and date from now on; its company keeps its own text and gets the same answer.
 */
export async function mergeFeatureRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const input = mergeSchema.parse({
      requestId: formData.get("requestId"),
      targetId: formData.get("targetId"),
    });
    if (input.requestId === input.targetId)
      throw new Error("Избери друга заявка.");
    const db = getDatabase();
    await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(featureRequests)
        .where(inArray(featureRequests.id, [input.requestId, input.targetId]))
        .for("update");
      const request = rows.find((row) => row.id === input.requestId);
      const target = rows.find((row) => row.id === input.targetId);
      if (!request || !target) throw new Error("Заявката не е намерена.");
      if (target.mergedIntoId)
        throw new Error("Избраната заявка вече е свързана с друга.");
      const [child] = await tx
        .select({ id: featureRequests.id })
        .from(featureRequests)
        .where(eq(featureRequests.mergedIntoId, request.id))
        .limit(1);
      if (child)
        throw new Error(
          "С тази заявка вече са свързани други. Свържи другите към нея.",
        );
      const statusChanged = request.status !== target.status;
      const replyChanged =
        Boolean(target.reply) && request.reply !== target.reply;
      const now = new Date();
      await tx
        .update(featureRequests)
        .set({
          mergedIntoId: target.id,
          status: target.status,
          dueOn: target.dueOn,
          reply: target.reply ?? request.reply,
          repliedAt: replyChanged ? now : request.repliedAt,
          releaseTitle: target.releaseTitle,
          releaseWhere: target.releaseWhere,
          releasedAt: target.releasedAt,
          ...(statusChanged || replyChanged ? { updatedAt: now } : {}),
        })
        .where(eq(featureRequests.id, request.id));
      if (statusChanged)
        await tx
          .insert(featureRequestEvents)
          .values({ requestId: request.id, status: target.status });
      await notifyRequestChange(tx, {
        organizationId: request.organizationId,
        requestId: request.id,
        title: request.title,
        status: target.status,
        statusChanged,
        replyChanged,
        dueOn: target.dueOn,
        releaseTitle: target.releaseTitle,
        releaseWhere: target.releaseWhere,
      });
    });
    revalidatePath("/app/admin/requests", "layout");
    revalidatePath("/app/requests", "layout");
  }, "Заявките не бяха свързани.");
}

/** Undoes a merge: the request keeps its current status and goes its own way again. */
export async function unmergeFeatureRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    await requirePlatformAdmin();
    const requestId = z.uuid().parse(formData.get("requestId"));
    await getDatabase()
      .update(featureRequests)
      .set({ mergedIntoId: null })
      .where(eq(featureRequests.id, requestId));
    revalidatePath("/app/admin/requests", "layout");
  }, "Заявката не беше разделена.");
}
