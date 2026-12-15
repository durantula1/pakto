import "server-only";

import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  calendarEvents,
  calendarReminders,
  caseProceedings,
  epepActs,
  epepCaseKinds,
  epepCourts,
  epepHearings,
  projects,
} from "@/db/schema";
import { sofiaToUtc } from "@/lib/sofia-time";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import {
  EpepError,
  listActs,
  listHearings,
  readLookupLists,
  searchByIncoming,
  searchCases,
  type EpepCase,
  type EpepFilingSearch,
  type EpepHearing,
  type EpepSearch,
} from "@/modules/epep/client";

const LISTS_MAX_AGE_MS = 7 * 24 * 3600_000;
const SYNC_EVERY_MS = 11 * 3600_000;
const MAX_FAILURES = 6;

type Db = ReturnType<typeof getDatabase>;

/** The courts and case kinds for the search form, read from ЕПЕП when missing or older than a week. */
export async function getLookupLists() {
  const db = getDatabase();
  const read = () =>
    Promise.all([
      db.select().from(epepCourts).orderBy(asc(epepCourts.name)),
      db.select().from(epepCaseKinds).orderBy(asc(epepCaseKinds.name)),
    ]);
  let [courts, kinds] = await read();
  const stale =
    !courts.length ||
    !kinds.length ||
    Date.now() - Math.min(...courts.map((row) => row.refreshedAt.getTime())) >
      LISTS_MAX_AGE_MS;
  if (stale) {
    try {
      const fresh = await readLookupLists();
      await db.transaction(async (tx) => {
        const now = new Date();
        for (const court of fresh.courts) {
          await tx
            .insert(epepCourts)
            .values({ id: court.id, name: court.name, refreshedAt: now })
            .onConflictDoUpdate({
              target: epepCourts.id,
              set: { name: court.name, refreshedAt: now },
            });
        }
        for (const kind of fresh.kinds) {
          await tx
            .insert(epepCaseKinds)
            .values({ id: kind.id, name: kind.name, refreshedAt: now })
            .onConflictDoUpdate({
              target: epepCaseKinds.id,
              set: { name: kind.name, refreshedAt: now },
            });
        }
      });
      [courts, kinds] = await read();
    } catch (cause) {
      // An old list is better than none; with no list at all the form cannot work.
      if (!courts.length || !kinds.length) throw cause;
      console.error("[epep] lists", cause);
    }
  }
  return {
    courts: courts.map(({ id, name }) => ({ id, name })),
    kinds: kinds.map(({ id, name }) => ({ id, name })),
  };
}

/** The case in ЕПЕП for the court, kind, number and year; null when there is none. */
export async function findCase(query: EpepSearch): Promise<EpepCase | null> {
  const matches = await searchCases(query);
  return matches[0] ?? null;
}

function hearingTime(item: EpepHearing) {
  const [date = "", clock = "00:00:00"] = item.date.split("T");
  const time = clock.slice(0, 5);
  return { startsAt: sofiaToUtc(date, time), allDay: time === "00:00" };
}

const dateOnly = (value?: string | null) => (value ? value.slice(0, 10) : null);

type Proceeding = typeof caseProceedings.$inferSelect;

/** One hearing or one act for the people following the project. */
async function tell(
  db: Db,
  proceeding: Proceeding,
  projectName: string,
  eventType: "epep_hearing" | "epep_act",
  title: string,
  body: string,
) {
  await notifyProjectStaff(db, {
    organizationId: proceeding.organizationId,
    projectId: proceeding.projectId,
    eventType,
    title,
    body: `${projectName}: ${body}`,
    href: `/app/projects/${proceeding.projectId}?tab=proceedings`,
  });
}

async function setReminders(
  db: Db,
  eventId: string,
  organizationId: string,
  startsAt: Date,
) {
  await db
    .delete(calendarReminders)
    .where(
      and(
        eq(calendarReminders.eventId, eventId),
        isNull(calendarReminders.sentAt),
      ),
    );
  const rows = [1440, 60]
    .map((minutes) => ({
      eventId,
      organizationId,
      offsetMinutes: minutes,
      recipient: "team" as const,
      sendAt: new Date(startsAt.getTime() - minutes * 60_000),
    }))
    .filter((row) => row.sendAt.getTime() > Date.now());
  if (rows.length)
    await db.insert(calendarReminders).values(rows).onConflictDoNothing();
}

/**
 * Brings the hearings, acts and judge of a linked proceeding up to date. The first run is silent (it loads
 * the history); after that a new or moved hearing and a new act notify the project's people.
 */
export async function syncProceeding(proceedingId: string) {
  const db = getDatabase();
  const [proceeding] = await db
    .select()
    .from(caseProceedings)
    .where(eq(caseProceedings.id, proceedingId))
    .limit(1);
  if (!proceeding || proceeding.epepCourtId == null)
    return {
      ok: false as const,
      error: "Производството не е свързано с ЕПЕП.",
    };
  const [project] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(eq(projects.id, proceeding.projectId))
    .limit(1);
  const projectName = project?.name ?? "Дело";
  const first = proceeding.epepSyncedAt == null;
  try {
    let gid = proceeding.epepGid;
    let found: EpepCase | null = null;
    if (!gid) {
      found = await findCase({
        courtId: proceeding.epepCourtId,
        caseKindId: proceeding.epepCaseKindId!,
        regNumber: proceeding.epepRegNumber!,
        regYear: proceeding.epepRegYear!,
      });
      if (!found)
        throw new EpepError(
          "Делото не е намерено в ЕПЕП. Провери съда, вида, номера и годината.",
        );
      gid = found.gid;
    }
    const [hearings, acts] = await Promise.all([
      listHearings(gid),
      listActs(gid),
    ]);

    await db.transaction(async (tx) => {
      const knownHearings = new Map(
        (
          await tx
            .select()
            .from(epepHearings)
            .where(eq(epepHearings.proceedingId, proceeding.id))
        ).map((row) => [row.epepGid, row]),
      );
      for (const item of hearings) {
        const { startsAt, allDay } = hearingTime(item);
        const canceled = Boolean(item.isCanceled);
        const past = startsAt.getTime() < Date.now();
        const eventStatus = canceled
          ? "cancelled"
          : past
            ? "done"
            : "scheduled";
        const label = [item.hearingType, item.hearingResult]
          .filter(Boolean)
          .join(" · ");
        const when = `${startsAt.toLocaleDateString("bg-BG", { timeZone: "Europe/Sofia" })}${allDay ? "" : ` ${startsAt.toLocaleTimeString("bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" })}`}`;
        const known = knownHearings.get(item.gid);
        if (!known) {
          const [event] = await tx
            .insert(calendarEvents)
            .values({
              organizationId: proceeding.organizationId,
              projectId: proceeding.projectId,
              proceedingId: proceeding.id,
              kind: "hearing",
              title:
                `Заседание${proceeding.caseNumber ? ` · ${proceeding.caseNumber}` : ""}`.slice(
                  0,
                  200,
                ),
              location:
                [proceeding.court, item.courtRoom]
                  .filter(Boolean)
                  .join(", ")
                  .slice(0, 200) || null,
              notes: label || null,
              startsAt,
              allDay,
              createdBy: proceeding.epepLinkedBy ?? proceeding.organizationId,
              status: eventStatus,
              outcomeNote:
                past && item.hearingResult ? item.hearingResult : null,
            })
            .returning({ id: calendarEvents.id });
          await tx.insert(epepHearings).values({
            organizationId: proceeding.organizationId,
            proceedingId: proceeding.id,
            epepGid: item.gid,
            startsAt,
            hearingType: item.hearingType ?? null,
            result: item.hearingResult ?? null,
            isCanceled: canceled,
            courtRoom: item.courtRoom ?? null,
            calendarEventId: event!.id,
          });
          if (eventStatus === "scheduled")
            await setReminders(
              tx as unknown as Db,
              event!.id,
              proceeding.organizationId,
              startsAt,
            );
          if (!first && !canceled && !past)
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Ново заседание по делото",
              `${when}${label ? `, ${label}` : ""}`,
            );
          continue;
        }
        const moved = known.startsAt.getTime() !== startsAt.getTime();
        const cancelChanged = known.isCanceled !== canceled;
        if (
          moved ||
          cancelChanged ||
          known.result !== (item.hearingResult ?? null)
        ) {
          await tx
            .update(epepHearings)
            .set({
              startsAt,
              hearingType: item.hearingType ?? null,
              result: item.hearingResult ?? null,
              isCanceled: canceled,
              courtRoom: item.courtRoom ?? null,
              updatedAt: new Date(),
            })
            .where(eq(epepHearings.id, known.id));
          if (known.calendarEventId) {
            const [event] = await tx
              .select({ status: calendarEvents.status })
              .from(calendarEvents)
              .where(eq(calendarEvents.id, known.calendarEventId))
              .limit(1);
            // A status the lawyer set by hand (done, postponed) stays; ЕПЕП only moves scheduled and cancelled events.
            const nextStatus =
              event &&
              (event.status === "scheduled" || event.status === "cancelled")
                ? eventStatus
                : event?.status;
            await tx
              .update(calendarEvents)
              .set({
                ...(moved ? { startsAt, allDay } : {}),
                status: nextStatus ?? "scheduled",
                notes: label || null,
                ...(past && item.hearingResult
                  ? { outcomeNote: item.hearingResult }
                  : {}),
                updatedAt: new Date(),
              })
              .where(eq(calendarEvents.id, known.calendarEventId));
            if (moved && eventStatus === "scheduled")
              await setReminders(
                tx as unknown as Db,
                known.calendarEventId,
                proceeding.organizationId,
                startsAt,
              );
          }
          if (!first && moved && !past)
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Заседанието е преместено",
              when,
            );
          if (!first && cancelChanged && canceled)
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Заседанието е отменено",
              when,
            );
        }
      }

      const knownActs = new Set(
        (
          await tx
            .select({ gid: epepActs.epepGid })
            .from(epepActs)
            .where(eq(epepActs.proceedingId, proceeding.id))
        ).map((row) => row.gid),
      );
      for (const act of acts) {
        if (knownActs.has(act.gid)) continue;
        await tx
          .insert(epepActs)
          .values({
            organizationId: proceeding.organizationId,
            proceedingId: proceeding.id,
            epepGid: act.gid,
            kind: act.actKindName ?? null,
            number: act.number == null ? null : String(act.number),
            signedOn: dateOnly(act.dateSigned),
            inPowerOn: dateOnly(act.dateInPower),
          })
          .onConflictDoNothing();
        if (!first)
          await tell(
            tx as unknown as Db,
            proceeding,
            projectName,
            "epep_act",
            "Нов акт по делото",
            [act.actKindName, act.number ? `№ ${act.number}` : null]
              .filter(Boolean)
              .join(" "),
          );
      }

      const judge = found?.judgeReporter ?? proceeding.epepJudge;
      const panel = found
        ? [found.departmentName, found.panelName].filter(Boolean).join(", ")
        : "";
      await tx
        .update(caseProceedings)
        .set({
          epepGid: gid,
          epepJudge: judge ?? null,
          ...(panel && !proceeding.panel ? { panel: panel.slice(0, 120) } : {}),
          epepSyncedAt: new Date(),
          epepSyncError: null,
          epepFailCount: 0,
          updatedAt: new Date(),
        })
        .where(eq(caseProceedings.id, proceeding.id));
    });
    return { ok: true as const };
  } catch (cause) {
    const message =
      cause instanceof EpepError
        ? cause.message
        : "Неочаквана грешка при четенето от ЕПЕП.";
    if (!(cause instanceof EpepError)) console.error("[epep] sync", cause);
    await db
      .update(caseProceedings)
      .set({
        epepSyncError: message,
        epepFailCount: sql`${caseProceedings.epepFailCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(caseProceedings.id, proceeding.id));
    return { ok: false as const, error: message };
  }
}

/**
 * Links a proceeding to a case in ЕПЕП: court and number are filled in, earlier copied hearings and acts
 * of another case go (calendar events stay), and a pending "очаква образуване" is cleared.
 */
export async function attachEpepCase(input: {
  organizationId: string;
  proceedingId: string;
  courtId: number;
  caseKindId: number;
  regNumber: number;
  regYear: number;
  linkedBy: string | null;
}) {
  const db = getDatabase();
  const [court] = await db
    .select()
    .from(epepCourts)
    .where(eq(epepCourts.id, input.courtId))
    .limit(1);
  const [kind] = await db
    .select()
    .from(epepCaseKinds)
    .where(eq(epepCaseKinds.id, input.caseKindId))
    .limit(1);
  if (!court || !kind) throw new EpepError("Избери съд и вид дело от списъка.");
  const [proceeding] = await db
    .select({ id: caseProceedings.id, projectId: caseProceedings.projectId })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.id, input.proceedingId),
        eq(caseProceedings.organizationId, input.organizationId),
      ),
    )
    .limit(1);
  if (!proceeding) throw new EpepError("Производството не е намерено.");
  await db.transaction(async (tx) => {
    await tx
      .update(caseProceedings)
      .set({
        court: court.name.slice(0, 120),
        caseNumber: `${kind.name} № ${input.regNumber}/${input.regYear}`.slice(
          0,
          60,
        ),
        epepCourtId: input.courtId,
        epepCaseKindId: input.caseKindId,
        epepRegNumber: input.regNumber,
        epepRegYear: input.regYear,
        epepGid: null,
        epepJudge: null,
        epepLinkedBy: input.linkedBy,
        epepSyncedAt: null,
        epepSyncError: null,
        epepFailCount: 0,
        ...noFiling,
        updatedAt: new Date(),
      })
      .where(eq(caseProceedings.id, proceeding.id));
    await tx
      .delete(epepHearings)
      .where(eq(epepHearings.proceedingId, proceeding.id));
    await tx.delete(epepActs).where(eq(epepActs.proceedingId, proceeding.id));
    await tx
      .update(projects)
      .set({ siteAddress: court.name, updatedAt: new Date() })
      .where(
        and(
          eq(projects.id, proceeding.projectId),
          eq(projects.organizationId, input.organizationId),
        ),
      );
  });
  return syncProceeding(proceeding.id);
}

/** Clears a pending "очаква образуване". */
export const noFiling = {
  epepFilingCourtId: null,
  epepFilingKindId: null,
  epepFilingNumber: null,
  epepFilingYear: null,
  epepFilingSince: null,
  epepFilingCheckedAt: null,
  epepFilingNote: null,
};

/** ЕПЕП's number of a case kind, from the cached list (the lookup answers with the name only). */
export async function kindIdByName(name: string) {
  const { kinds } = await getLookupLists();
  return kinds.find((kind) => kind.name === name)?.id ?? null;
}

/** Cases formed from a filed document, looked up by its incoming number. */
export function findByIncoming(query: EpepFilingSearch) {
  return searchByIncoming(query);
}

/**
 * One filed claim waiting for its case: with exactly one case formed from it, the proceeding is linked
 * and the team is told; with several, the lawyer picks one; with none, it waits for the next check.
 */
export async function checkFiling(proceedingId: string) {
  const db = getDatabase();
  const [proceeding] = await db
    .select()
    .from(caseProceedings)
    .where(eq(caseProceedings.id, proceedingId))
    .limit(1);
  if (
    !proceeding?.epepFilingCourtId ||
    !proceeding.epepFilingNumber ||
    !proceeding.epepFilingYear
  )
    return { ok: false as const, error: "Няма входящ номер за проверка." };
  const checked = (note: string | null) =>
    db
      .update(caseProceedings)
      .set({ epepFilingCheckedAt: new Date(), epepFilingNote: note })
      .where(eq(caseProceedings.id, proceeding.id));
  try {
    const found = await searchByIncoming({
      courtId: proceeding.epepFilingCourtId,
      caseKindId: proceeding.epepFilingKindId ?? null,
      docNumber: proceeding.epepFilingNumber,
      docYear: proceeding.epepFilingYear,
    });
    if (!found.length) {
      await checked(null);
      return { ok: true as const, formed: false as const };
    }
    if (found.length > 1) {
      await checked(
        `Намерихме ${found.length} дела с този входящ номер: ${found.map((item) => `${item.caseKindName} № ${item.regNumber}/${item.regYear}`).join("; ")}. Свържи правилното ръчно.`.slice(
          0,
          500,
        ),
      );
      return { ok: true as const, formed: false as const };
    }
    const formed = found[0]!;
    const caseKindId =
      proceeding.epepFilingKindId ?? (await kindIdByName(formed.caseKindName));
    if (!caseKindId) {
      await checked(
        `Делото е образувано (${formed.caseKindName} № ${formed.regNumber}/${formed.regYear}), но не разпознахме вида. Свържи го по номер.`,
      );
      return { ok: true as const, formed: false as const };
    }
    const synced = await attachEpepCase({
      organizationId: proceeding.organizationId,
      proceedingId: proceeding.id,
      courtId: formed.courtId,
      caseKindId,
      regNumber: formed.regNumber,
      regYear: formed.regYear,
      linkedBy: proceeding.epepLinkedBy,
    });
    const [project] = await db
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, proceeding.projectId))
      .limit(1);
    await notifyProjectStaff(db, {
      organizationId: proceeding.organizationId,
      projectId: proceeding.projectId,
      eventType: "epep_formed",
      title: `Образувано: ${formed.caseKindName} № ${formed.regNumber}/${formed.regYear}`,
      body: `${project?.name ?? ""}: ${formed.courtName}, по вх. № ${proceeding.epepFilingNumber}/${proceeding.epepFilingYear}.${formed.judgeReporter ? ` Съдия-докладчик ${formed.judgeReporter}.` : ""}`,
      href: `/app/projects/${proceeding.projectId}?tab=proceedings`,
    });
    return { ok: true as const, formed: true as const, synced: synced.ok };
  } catch (cause) {
    const message =
      cause instanceof EpepError
        ? cause.message
        : "Неочаквана грешка при проверката в ЕПЕП.";
    if (!(cause instanceof EpepError)) console.error("[epep] filing", cause);
    await checked(`Последната проверка не успя: ${message}`);
    return { ok: false as const, error: message };
  }
}

/**
 * The daily run: every pending linked proceeding not read in the last 11 hours, oldest first. One that failed
 * six times in a row waits for a manual "Обнови".
 */
export async function runEpepSync(limit = 60) {
  const db = getDatabase();
  const due = await db
    .select({ id: caseProceedings.id })
    .from(caseProceedings)
    .where(
      and(
        isNotNull(caseProceedings.epepCourtId),
        inArray(caseProceedings.status, ["pending", "suspended"]),
        lt(caseProceedings.epepFailCount, MAX_FAILURES),
        or(
          isNull(caseProceedings.epepSyncedAt),
          lt(
            caseProceedings.epepSyncedAt,
            new Date(Date.now() - SYNC_EVERY_MS),
          ),
        ),
      ),
    )
    .orderBy(sql`${caseProceedings.epepSyncedAt} asc nulls first`)
    .limit(limit);
  let ok = 0;
  let failed = 0;
  for (const { id } of due) {
    const result = await syncProceeding(id);
    if (result.ok) ok++;
    else failed++;
  }
  // Filed claims waiting for their case number, each asked again after 11 hours.
  const filings = await db
    .select({ id: caseProceedings.id })
    .from(caseProceedings)
    .where(
      and(
        isNotNull(caseProceedings.epepFilingNumber),
        isNull(caseProceedings.epepCourtId),
        or(
          isNull(caseProceedings.epepFilingCheckedAt),
          lt(
            caseProceedings.epepFilingCheckedAt,
            new Date(Date.now() - SYNC_EVERY_MS),
          ),
        ),
      ),
    )
    .orderBy(sql`${caseProceedings.epepFilingCheckedAt} asc nulls first`)
    .limit(Math.max(10, Math.floor(limit / 3)));
  let formed = 0;
  for (const { id } of filings) {
    const result = await checkFiling(id);
    if (result.ok && result.formed) formed++;
  }
  return { due: due.length, ok, failed, filings: filings.length, formed };
}
