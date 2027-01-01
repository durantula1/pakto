"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { documentRequests, projects, timelineEvents } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { sofiaToUtc } from "@/lib/sofia-time";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { sendClientEmail } from "@/modules/notifications/client";

const dayFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const showDay = (date: string) =>
  dayFormat.format(new Date(`${date}T12:00:00Z`));

function revalidate(projectId: string, publicId?: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app");
  if (publicId) revalidatePath(`/portal/${publicId}`);
}

async function ownRequest(requestId: string) {
  const context = await requireTenantContext();
  const db = getDatabase();
  const [request] = await db
    .select({
      id: documentRequests.id,
      projectId: documentRequests.projectId,
      title: documentRequests.title,
      status: documentRequests.status,
      publicId: projects.publicId,
    })
    .from(documentRequests)
    .innerJoin(projects, eq(projects.id, documentRequests.projectId))
    .where(
      and(
        eq(documentRequests.id, requestId),
        eq(documentRequests.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!request) throw new Error("Заявката не е намерена.");
  await requireProjectCapability(context, request.projectId, "manage");
  return { context, request, db };
}

/** "Поискай документ": one or more lines (one document a line) go to the client, with one email. */
export async function createDocumentRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        projectId: z.uuid(),
        titles: z
          .string()
          .trim()
          .min(2, "Напиши какъв документ ти трябва.")
          .max(2000),
        note: z
          .string()
          .trim()
          .max(2000)
          .optional()
          .transform((value) => value || null),
        dueOn: z
          .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
          .optional()
          .transform((value) => value || null),
        notify: z.literal("on").optional(),
      })
      .parse(Object.fromEntries(formData));
    const titles = data.titles
      .split("\n")
      .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
      .filter((line) => line.length >= 2)
      .slice(0, 20)
      .map((line) => line.slice(0, 200));
    if (!titles.length) throw new Error("Напиши какъв документ ти трябва.");
    const context = await requireTenantContext();
    await requireProjectCapability(context, data.projectId, "manage");
    const db = getDatabase();
    const [project] = await db
      .select({ publicId: projects.publicId, name: projects.name })
      .from(projects)
      .where(
        and(
          eq(projects.id, data.projectId),
          eq(projects.organizationId, context.organizationId),
        ),
      )
      .limit(1);
    if (!project) throw new Error("Делото не е намерено.");
    await db.transaction(async (tx) => {
      // A millisecond apart, so the list keeps the order the lawyer typed.
      const now = Date.now();
      await tx.insert(documentRequests).values(
        titles.map((title, index) => ({
          createdAt: new Date(now + index),
          organizationId: context.organizationId,
          projectId: data.projectId,
          title,
          note: data.note,
          dueOn: data.dueOn,
          createdBy: context.userId,
        })),
      );
      await tx.insert(timelineEvents).values({
        organizationId: context.organizationId,
        projectId: data.projectId,
        actorType: "staff",
        actorId: context.userId,
        eventType: "document_requested",
        visibility: "client",
        metadata: { titles },
      });
    });
    if (data.notify) {
      const intro = (matter: string) =>
        `Моля, изпратете ${titles.length === 1 ? "следния документ" : "следните документи"} по ${matter} „${project.name}“. Можете да ги качите или снимате директно от портала.`;
      await sendClientEmail(data.projectId, {
        subject:
          titles.length === 1
            ? `Нужен документ: ${titles[0]}`
            : `Нужни са ${titles.length} документа`,
        intro: intro("делото"),
        outsideCourt: { intro: intro("казуса") },
        facts: [
          ...titles.map(
            (title, index) => [`${index + 1}.`, title] as [string, string],
          ),
          ...(data.dueOn
            ? [["До", showDay(data.dueOn)] as [string, string]]
            : []),
          ...(data.note ? [["Указания", data.note] as [string, string]] : []),
        ],
        cta: "Изпратете документите",
      }).catch((cause) => console.error("[document-request]", cause));
    }
    revalidate(data.projectId, project.publicId);
  }, "Заявката не беше изпратена.");
}

/**
 * "Напомни" in "Днес": one letter with every document of the case the client still owes, at most once a day.
 */
export async function remindDocumentsAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const projectId = z.uuid().parse(formData.get("projectId"));
    const context = await requireTenantContext();
    await requireProjectCapability(context, projectId, "manage");
    const db = getDatabase();
    const open = await db
      .select({
        id: documentRequests.id,
        title: documentRequests.title,
        dueOn: documentRequests.dueOn,
        remindedAt: documentRequests.remindedAt,
      })
      .from(documentRequests)
      .where(
        and(
          eq(documentRequests.projectId, projectId),
          eq(documentRequests.organizationId, context.organizationId),
          eq(documentRequests.status, "open"),
        ),
      )
      .orderBy(asc(documentRequests.createdAt));
    if (!open.length) throw new Error("Клиентът вече изпрати всичко.");
    // Claimed before sending, so two taps never send two letters.
    const claimed = await db
      .update(documentRequests)
      .set({ remindedAt: new Date() })
      .where(
        and(
          inArray(
            documentRequests.id,
            open.map((item) => item.id),
          ),
          or(
            isNull(documentRequests.remindedAt),
            lt(documentRequests.remindedAt, sofiaToUtc(sofiaTodayIso())),
          ),
        ),
      )
      .returning({ id: documentRequests.id });
    const ids = new Set(claimed.map((item) => item.id));
    const waiting = open.filter((item) => ids.has(item.id));
    if (!waiting.length)
      throw new Error("Клиентът вече получи напомняне днес.");
    const intro = (matter: string) =>
      `${context.organizationName} Ви напомня, че очаква от Вас ${waiting.length === 1 ? "следния документ" : "следните документи"} по ${matter}. Можете да ги качите или снимате директно от портала.`;
    const sent = await sendClientEmail(projectId, {
      subject:
        waiting.length === 1
          ? `Напомняне за документ: ${waiting[0]!.title}`
          : `Напомняне за ${waiting.length} документа`,
      intro: intro("делото"),
      outsideCourt: { intro: intro("казуса") },
      facts: waiting.map(
        (item) =>
          [
            "Документ",
            `${item.title}${item.dueOn ? `, до ${showDay(item.dueOn)}` : ""}`,
          ] as [string, string],
      ),
      cta: "Изпратете документите",
      outro: "Ако вече сте ги изпратили, не е нужно да правите нищо повече.",
    }).catch((cause) => {
      console.error("[document-reminder]", cause);
      return false;
    });
    if (!sent) {
      // Nothing went out, so the next try must not be told to wait a day.
      for (const item of waiting)
        await db
          .update(documentRequests)
          .set({ remindedAt: item.remindedAt })
          .where(eq(documentRequests.id, item.id));
      throw new Error(
        "Писмото не тръгна: клиентът няма имейл или активен линк.",
      );
    }
    await db.insert(timelineEvents).values({
      organizationId: context.organizationId,
      projectId,
      actorType: "staff",
      actorId: context.userId,
      eventType: "client_reminded",
      visibility: "internal",
      metadata: { title: waiting.map((item) => item.title).join(", ") },
    });
    revalidate(projectId);
  }, "Напомнянето не беше изпратено.");
}

/** The document is what was asked for. */
export async function acceptDocumentRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const requestId = z.uuid().parse(formData.get("requestId"));
    const { request, db } = await ownRequest(requestId);
    if (request.status !== "received")
      throw new Error("Клиентът още не е изпратил документа.");
    await db
      .update(documentRequests)
      .set({
        status: "accepted",
        acceptedAt: new Date(),
        returnReason: null,
        updatedAt: new Date(),
      })
      .where(eq(documentRequests.id, request.id));
    revalidate(request.projectId, request.publicId);
  }, "Не беше прието.");
}

/** Sent back with the reason; the client sees it in the portal and gets an email. */
export async function returnDocumentRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const data = z
      .object({
        requestId: z.uuid(),
        reason: z.string().trim().min(3, "Напиши какво не е наред.").max(1000),
      })
      .parse(Object.fromEntries(formData));
    const { request, db } = await ownRequest(data.requestId);
    if (request.status !== "received")
      throw new Error("Няма изпратен документ за връщане.");
    await db
      .update(documentRequests)
      .set({
        status: "open",
        returnReason: data.reason,
        acceptedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(documentRequests.id, request.id));
    await sendClientEmail(request.projectId, {
      subject: `Документът трябва да се изпрати отново: ${request.title}`,
      intro: `Документът „${request.title}“ не е точно това, което е нужно. Моля, изпратете го отново.`,
      facts: [["Причина", data.reason]],
      cta: "Изпратете отново",
    }).catch((cause) => console.error("[document-request]", cause));
    revalidate(request.projectId, request.publicId);
  }, "Не беше върнато.");
}

/** No longer needed: it disappears from the client's list. */
export async function cancelDocumentRequestAction(
  formData: FormData,
): Promise<ActionResult> {
  return attempt(async () => {
    const requestId = z.uuid().parse(formData.get("requestId"));
    const { request, db } = await ownRequest(requestId);
    await db
      .update(documentRequests)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(documentRequests.id, request.id));
    revalidate(request.projectId, request.publicId);
  }, "Не беше отменено.");
}
