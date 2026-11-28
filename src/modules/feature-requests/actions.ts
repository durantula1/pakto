"use server";

import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { featureRequestEvents, featureRequests, profiles } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { putFile } from "@/lib/storage";
import { sniffMimeType } from "@/modules/change-orders/attachment-data";
import {
  FEATURE_REQUEST_BUCKET,
  IMAGE_MAX_BYTES,
  imageExtensions,
} from "./files";
import { featureRequestModules, MAX_OPEN_REQUESTS } from "./labels";
import { emailAdminsAboutRequest } from "./notify";
import { countOpenRequests } from "./queries";

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Напиши накратко какво ти липсва (поне 3 знака).")
    .max(120, "Заглавието е до 120 знака."),
  body: z
    .string()
    .trim()
    .min(10, "Опиши как би ти помогнало (поне 10 знака).")
    .max(2000, "Описанието е до 2000 знака."),
  module: z.enum(featureRequestModules, { error: "Избери къде в Pakto." }),
});

/**
 * "Заяви функция": anyone in the company can ask; everyone in the company sees it. The optional screenshot
 * is checked by its bytes, not its name, and kept under the company's folder.
 */
export async function createFeatureRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  let createdId: string | null = null;
  const result = await attempt(async () => {
    const context = await requireTenantContext();
    const input = schema.parse({
      title: formData.get("title") ?? "",
      body: formData.get("body") ?? "",
      module: formData.get("module") ?? "",
    });
    if (
      (await countOpenRequests(context.organizationId)) >= MAX_OPEN_REQUESTS
    ) {
      throw new Error(
        `Фирмата има ${MAX_OPEN_REQUESTS} отворени заявки. Изчакай отговор по тях, преди да добавиш нова.`,
      );
    }

    const image = formData.get("image");
    let imageBytes: Uint8Array | null = null;
    let extension: string | null = null;
    if (image instanceof File && image.size > 0) {
      if (image.size > IMAGE_MAX_BYTES)
        throw new Error("Снимката трябва да е до 5 MB.");
      imageBytes = new Uint8Array(await image.arrayBuffer());
      const mime = sniffMimeType(imageBytes);
      extension = mime
        ? (imageExtensions[mime as keyof typeof imageExtensions] ?? null)
        : null;
      if (!extension)
        throw new Error("Приемаме снимки във формат PNG, JPG или WebP.");
    }

    const id = randomUUID();
    const imagePath = extension
      ? `${context.organizationId}/${id}.${extension}`
      : null;
    if (imageBytes && imagePath)
      await putFile(FEATURE_REQUEST_BUCKET, imagePath, imageBytes);

    const db = getDatabase();
    const [row] = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(featureRequests)
        .values({
          id,
          organizationId: context.organizationId,
          authorUserId: context.userId,
          title: input.title,
          body: input.body,
          module: input.module,
          imagePath,
        })
        .returning({ number: featureRequests.number });
      await tx
        .insert(featureRequestEvents)
        .values({ requestId: id, status: "received" });
      return inserted;
    });

    const [author] = await db
      .select({ name: profiles.displayName, email: profiles.email })
      .from(profiles)
      .where(eq(profiles.id, context.userId))
      .limit(1);
    emailAdminsAboutRequest({
      requestId: id,
      number: row!.number,
      title: input.title,
      body: input.body,
      module: input.module,
      organizationName: context.organizationName,
      authorName: author?.name ?? "",
      authorEmail: author?.email ?? null,
    });
    createdId = id;
  }, "Заявката не беше изпратена. Опитай отново.");
  if (result.error || !createdId) return result;
  revalidatePath("/app/requests");
  redirect(`/app/requests/${createdId}?sent=1`);
}
