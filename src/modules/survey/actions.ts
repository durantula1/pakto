"use server";

import { isNull } from "drizzle-orm";
import { z } from "zod";
import "@/lib/zod-messages";

import { getDatabase } from "@/db";
import { surveyResponses } from "@/db/schema";
import { attempt, type ActionResult } from "@/lib/action-result";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { areasFor, COMMENT_MAX, SURVEY } from "./config";
import { isInvited } from "./queries";

const schema = z.object({
  rating: z.number().int().min(1).max(5),
  areas: z.array(z.string()).max(20),
  comment: z
    .string()
    .trim()
    .max(COMMENT_MAX, `Текстът е до ${COMMENT_MAX} знака.`)
    .transform((value) => value || null),
});

/** Saves the caller's own answer, once. The person and the company come from the session, never from the form. */
export async function answerSurveyAction(input: {
  rating: number;
  areas: string[];
  comment: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    const context = await requireTenantContext();
    const { rating, areas, comment } = schema.parse(input);
    if (!(await isInvited(context.userId)))
      throw new Error("Анкетата вече е затворена.");
    const known = areasFor(context.features.vertical === "legal");
    const answer = {
      rating,
      areas: Object.keys(known).filter((area) => areas.includes(area)),
      comment,
      createdAt: new Date(),
    };
    await getDatabase()
      .insert(surveyResponses)
      .values({
        survey: SURVEY,
        userId: context.userId,
        organizationId: context.organizationId,
        ...answer,
      })
      // Closed in one tab and answered in another: the answer wins. A given answer is never overwritten.
      .onConflictDoUpdate({
        target: [surveyResponses.survey, surveyResponses.userId],
        set: answer,
        setWhere: isNull(surveyResponses.rating),
      });
  }, "Отговорът не беше изпратен. Опитай отново.");
}

/** Closed with the X: counted for the admin (first time only); it still opens at the next visit until answered. */
export async function dismissSurveyAction() {
  const context = await requireTenantContext();
  if (!(await isInvited(context.userId))) return;
  await getDatabase()
    .insert(surveyResponses)
    .values({
      survey: SURVEY,
      userId: context.userId,
      organizationId: context.organizationId,
    })
    .onConflictDoNothing();
}
