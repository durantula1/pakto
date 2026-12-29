import "server-only";

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { extractText, getDocumentProxy } from "unpdf";

import { getDatabase } from "@/db";
import {
  caseProceedings,
  epepActs,
  projectDocuments,
  projects,
} from "@/db/schema";
import {
  cleanName,
  storeGeneratedDocument,
} from "@/modules/documents/operations";
import { actName } from "@/modules/epep/acts";
import { EpepDownError, readActFile } from "@/modules/epep/client";

/**
 * The published texts of the acts (https://ecase.justice.bg/act/getactpublicfile): saved as PDF among the
 * case's documents and searchable by their words. A court publishes days or weeks after signing, so a missing
 * text is asked for again after 1, 2, 4… days, at most a week apart, eight times in all.
 */

export const ACTS_FOLDER = "Решения и определения";
const MAX_TRIES = 8;
/** An act older than four months without a text will hardly get one. */
const OLD_TRIES = 2;
const MAX_TEXT = 300_000;
const MAX_PAGES = 200;

async function pdfText(bytes: Uint8Array) {
  try {
    // PDF.js takes the buffer over, so it gets its own copy.
    const pdf = await getDocumentProxy(bytes.slice());
    try {
      const { text } = await extractText(pdf, {
        pages: Array.from(
          { length: Math.min(pdf.numPages, MAX_PAGES) },
          (_, index) => index + 1,
        ),
      });
      return text
        .join(" ")
        .replaceAll("\u0000", "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_TEXT);
    } finally {
      await pdf.loadingTask.destroy();
    }
  } catch (cause) {
    // A scan or a broken file is still worth keeping; it is only not searchable.
    console.error("[act-text]", cause);
    return "";
  }
}

/** "Решение № 55 от 26.12.2026.pdf", with a number at the end when another act already has the name. */
async function freeName(projectId: string, name: string) {
  const taken = new Set(
    (
      await getDatabase()
        .select({ name: projectDocuments.name })
        .from(projectDocuments)
        .where(
          and(
            eq(projectDocuments.projectId, projectId),
            eq(projectDocuments.folder, ACTS_FOLDER),
          ),
        )
    ).map((row) => row.name),
  );
  for (let index = 1; ; index++) {
    const candidate = `${name}${index > 1 ? ` (${index})` : ""}.pdf`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Takes the texts that are due, the newest acts first, until the time is up or ЕПЕП stops answering. */
export async function fetchActFiles(budgetMs: number) {
  const until = Date.now() + budgetMs;
  const db = getDatabase();
  let saved = 0;
  let missing = 0;
  let failed = 0;
  while (Date.now() < until) {
    const [act] = await db
      .select({
        id: epepActs.id,
        gid: epepActs.epepGid,
        kind: epepActs.kind,
        number: epepActs.number,
        signedOn: epepActs.signedOn,
        tries: epepActs.fileTries,
        organizationId: epepActs.organizationId,
        projectId: caseProceedings.projectId,
      })
      .from(epepActs)
      .innerJoin(
        caseProceedings,
        and(
          eq(caseProceedings.id, epepActs.proceedingId),
          isNotNull(caseProceedings.epepCourtId),
        ),
      )
      .innerJoin(
        projects,
        and(
          eq(projects.id, caseProceedings.projectId),
          eq(projects.status, "active"),
        ),
      )
      .where(
        and(
          sql`${epepActs.fileState} is distinct from 'saved'`,
          sql`${epepActs.fileTries} < case when ${epepActs.signedOn} < current_date - 120 then ${OLD_TRIES}::int else ${MAX_TRIES}::int end`,
          sql`(${epepActs.fileCheckedAt} is null or ${epepActs.fileCheckedAt} < now() - least(power(2, ${epepActs.fileTries} - 1), 7) * interval '1 day')`,
        ),
      )
      .orderBy(
        sql`(${epepActs.fileCheckedAt} is null) desc`,
        sql`${epepActs.signedOn} desc nulls last`,
      )
      .limit(1);
    if (!act) break;
    // Claimed before the request, so two runs never fetch the same act and a failing one cannot loop.
    const [claimed] = await db
      .update(epepActs)
      .set({ fileCheckedAt: new Date(), fileTries: act.tries + 1 })
      .where(and(eq(epepActs.id, act.id), eq(epepActs.fileTries, act.tries)))
      .returning({ id: epepActs.id });
    if (!claimed) continue;
    try {
      const bytes = await readActFile(act.gid);
      if (!bytes) {
        missing++;
        await db
          .update(epepActs)
          .set({ fileState: "missing" })
          .where(and(eq(epepActs.id, act.id), isNull(epepActs.documentId)));
        continue;
      }
      const day = act.signedOn?.split("-").reverse().join(".");
      const document = await storeGeneratedDocument({
        organizationId: act.organizationId,
        projectId: act.projectId,
        folder: ACTS_FOLDER,
        name: await freeName(
          act.projectId,
          cleanName(`${actName(act)}${day ? ` от ${day}` : ""}`).slice(0, 180),
        ),
        bytes,
        userId: null,
      });
      await db
        .update(epepActs)
        .set({
          fileState: "saved",
          documentId: document.id,
          bodyText: (await pdfText(bytes)) || null,
        })
        .where(eq(epepActs.id, act.id));
      saved++;
    } catch (cause) {
      failed++;
      console.error("[act-file]", act.id, cause);
      if (cause instanceof EpepDownError) {
        // Not the act's fault: the try is given back, and the rest waits for the next run.
        await db
          .update(epepActs)
          .set({ fileTries: act.tries, fileCheckedAt: null })
          .where(eq(epepActs.id, act.id));
        break;
      }
    }
  }
  return { saved, missing, failed };
}
