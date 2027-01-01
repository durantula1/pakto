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
  caseDetails,
  caseProceedings,
  epepActs,
  epepCaseKinds,
  epepCourts,
  epepHearings,
  projects,
} from "@/db/schema";
import { nonWorkingReason } from "@/lib/legal-deadlines";
import { addDays, sofiaParts, sofiaToUtc } from "@/lib/sofia-time";
import { canBeReserved } from "@/modules/cases/labels";
import { canCarryDeadline } from "@/modules/epep/acts";
import { nextReserved } from "@/modules/epep/reserved";
import { sendClientEmail } from "@/modules/notifications/client";
import { notifyProjectStaff } from "@/modules/notifications/staff";
import {
  EpepDownError,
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
/** On a working day each case is read about every 3.5 hours (at least four times between 06 and 20), otherwise twice. */
const WORKDAY_EVERY_MS = 3.5 * 3600_000;
const WEEKEND_EVERY_MS = 11 * 3600_000;
/** A case the portal did not answer for is asked again this soon. */
const DOWN_RETRY_MS = 30 * 60_000;
const MAX_FAILURES = 6;
/** This many "portal is down" answers in a row end the run: the next one is ten minutes away. */
const MAX_DOWN = 3;
/** An act signed at most this many days before the first reading may still have an open deadline. */
const RECENT_ACT_DAYS = 14;

function syncEvery(now = Date.now()) {
  return nonWorkingReason(sofiaParts(new Date(now)).date)
    ? WEEKEND_EVERY_MS
    : WORKDAY_EVERY_MS;
}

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
  actId?: string,
) {
  await notifyProjectStaff(db, {
    organizationId: proceeding.organizationId,
    projectId: proceeding.projectId,
    eventType,
    title,
    body: `${projectName}: ${body}`,
    push: [proceeding.caseNumber, body].filter(Boolean).join(" · "),
    href: `/app/projects/${proceeding.projectId}?tab=proceedings${actId ? `&act=${actId}` : ""}`,
  });
}

/** What the client hears about, when "Клиентът вижда заседанията от съда" is on for the case. */
type ClientNews = { change: "new" | "moved" | "cancelled"; when: string };

const clientNewsLabels = {
  new: { subject: "Насрочено заседание", fact: "Ново заседание" },
  moved: { subject: "Преместено заседание", fact: "Нова дата" },
  cancelled: { subject: "Отменено заседание", fact: "Отменено" },
} as const;

/** One email per reading, however many hearings changed. Sent after the commit; a failure never undoes the reading. */
async function tellClient(
  projectId: string,
  court: string,
  news: ClientNews[],
) {
  if (!news.length) return;
  const only = news.length === 1 ? news[0]! : null;
  await sendClientEmail(projectId, {
    subject: only
      ? `${clientNewsLabels[only.change].subject} · ${only.when}`
      : "Промяна в заседанията по делото",
    intro: only
      ? only.change === "new"
        ? "Съдът насрочи заседание по делото Ви."
        : only.change === "moved"
          ? "Съдът премести заседание по делото Ви."
          : "Съдът отмени заседание по делото Ви."
      : "Съдът промени заседанията по делото Ви.",
    facts: [
      ...news.map(
        (item) =>
          [clientNewsLabels[item.change].fact, item.when] as [string, string],
      ),
      ...(court ? [["Къде", court] as [string, string]] : []),
    ],
    cta: "Отворете делото",
    outro: "Ако имате въпрос, обадете се на адвоката си.",
  }).catch((cause) => console.error("[epep] client email", cause));
}

/** Moves the reminders of an event with its hearing, the lawyer's own choices included. */
async function moveReminders(
  db: Db,
  eventId: string,
  organizationId: string,
  startsAt: Date,
) {
  const rows = await db
    .select({
      id: calendarReminders.id,
      minutes: calendarReminders.offsetMinutes,
    })
    .from(calendarReminders)
    .where(eq(calendarReminders.eventId, eventId));
  if (!rows.length) {
    await setReminders(db, eventId, organizationId, startsAt);
    return;
  }
  for (const row of rows) {
    const sendAt = new Date(startsAt.getTime() - row.minutes * 60_000);
    if (sendAt.getTime() <= Date.now())
      await db
        .delete(calendarReminders)
        .where(eq(calendarReminders.id, row.id));
    else
      await db
        .update(calendarReminders)
        .set({
          sendAt,
          sentAt: null,
          outcome: null,
          outcomeNote: null,
          attempts: 0,
        })
        .where(eq(calendarReminders.id, row.id));
  }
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
  const news: ClientNews[] = [];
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
      // The row is locked: "Обнови" pressed during the scheduled reading waits, then sees what it wrote.
      const [locked] = await tx
        .select({
          syncedAt: caseProceedings.epepSyncedAt,
          status: caseProceedings.status,
          instance: caseProceedings.instance,
          reservedOn: caseProceedings.reservedOn,
        })
        .from(caseProceedings)
        .where(eq(caseProceedings.id, proceeding.id))
        .for("update");
      const first = locked?.syncedAt == null;
      const [details] = await tx
        .select({ share: caseDetails.shareHearings })
        .from(caseDetails)
        .where(eq(caseDetails.projectId, proceeding.projectId))
        .limit(1);
      const share = details?.share ?? false;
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
          // The lawyer may have typed the same hearing in already: it is linked, not doubled.
          const [typed] = await tx
            .select({
              id: calendarEvents.id,
              clientVisible: calendarEvents.clientVisible,
            })
            .from(calendarEvents)
            .where(
              and(
                eq(calendarEvents.organizationId, proceeding.organizationId),
                eq(calendarEvents.projectId, proceeding.projectId),
                eq(calendarEvents.kind, "hearing"),
                eq(calendarEvents.startsAt, startsAt),
                eq(calendarEvents.status, "scheduled"),
                sql`not exists (select 1 from ${epepHearings} h where h.calendar_event_id = ${calendarEvents.id})`,
              ),
            )
            .limit(1);
          if (typed) {
            await tx
              .update(calendarEvents)
              .set({
                proceedingId: proceeding.id,
                ...(share && !past ? { clientVisible: true } : {}),
                ...(eventStatus !== "scheduled" ? { status: eventStatus } : {}),
                ...(past && item.hearingResult
                  ? { outcomeNote: item.hearingResult }
                  : {}),
                updatedAt: new Date(),
              })
              .where(eq(calendarEvents.id, typed.id));
            await tx.insert(epepHearings).values({
              organizationId: proceeding.organizationId,
              proceedingId: proceeding.id,
              epepGid: item.gid,
              startsAt,
              hearingType: item.hearingType ?? null,
              result: item.hearingResult ?? null,
              isCanceled: canceled,
              courtRoom: item.courtRoom ?? null,
              calendarEventId: typed.id,
            });
            if (!first && share && !past && !canceled && !typed.clientVisible)
              news.push({ change: "new", when });
            continue;
          }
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
              clientVisible: share && !past,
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
          if (!first && !canceled && !past) {
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Ново заседание по делото",
              `${when}${label ? `, ${label}` : ""}`,
            );
            if (share) news.push({ change: "new", when });
          }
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
              await moveReminders(
                tx as unknown as Db,
                known.calendarEventId,
                proceeding.organizationId,
                startsAt,
              );
          }
          if (!first && moved && !past && !canceled) {
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Заседанието е преместено",
              when,
            );
            if (share) news.push({ change: "moved", when });
          }
          if (!first && cancelChanged && canceled) {
            await tell(
              tx as unknown as Db,
              proceeding,
              projectName,
              "epep_hearing",
              "Заседанието е отменено",
              when,
            );
            if (share && !past) news.push({ change: "cancelled", when });
          }
        }
      }

      const recentFrom = addDays(sofiaParts(new Date()).date, -RECENT_ACT_DAYS);
      const savedActs = await tx
        .select({
          gid: epepActs.epepGid,
          kind: epepActs.kind,
          signedOn: epepActs.signedOn,
        })
        .from(epepActs)
        .where(eq(epepActs.proceedingId, proceeding.id));
      const knownActs = new Set(savedActs.map((row) => row.gid));
      const reservedOn =
        locked?.status === "pending" && canBeReserved(locked.instance)
          ? nextReserved(
              locked.reservedOn,
              {
                hearings: [...knownHearings.values()].map((row) => ({
                  gid: row.epepGid,
                  date: sofiaParts(row.startsAt).date,
                  type: row.hearingType,
                  result: row.result,
                  canceled: row.isCanceled,
                })),
                acts: savedActs,
              },
              {
                hearings: hearings.map((item) => ({
                  gid: item.gid,
                  date: sofiaParts(hearingTime(item).startsAt).date,
                  type: item.hearingType ?? null,
                  result: item.hearingResult ?? null,
                  canceled: Boolean(item.isCanceled),
                })),
                acts: acts.map((act) => ({
                  gid: act.gid,
                  kind: act.actKindName ?? null,
                  signedOn: dateOnly(act.dateSigned),
                })),
              },
            )
          : (locked?.reservedOn ?? null);
      for (const act of acts) {
        const inPowerOn = dateOnly(act.dateInPower);
        if (knownActs.has(act.gid)) {
          // An act that entered into force has no open deadline left to ask about.
          if (inPowerOn)
            await tx
              .update(epepActs)
              .set({
                inPowerOn,
                serviceState: sql`case when ${epepActs.serviceState} = 'waiting' then 'dismissed' else ${epepActs.serviceState} end`,
              })
              .where(
                and(
                  eq(epepActs.proceedingId, proceeding.id),
                  eq(epepActs.epepGid, act.gid),
                  isNull(epepActs.inPowerOn),
                ),
              );
          continue;
        }
        const signedOn = dateOnly(act.dateSigned);
        const [saved] = await tx
          .insert(epepActs)
          .values({
            organizationId: proceeding.organizationId,
            proceedingId: proceeding.id,
            epepGid: act.gid,
            kind: act.actKindName ?? null,
            number: act.number == null ? null : String(act.number),
            signedOn,
            inPowerOn,
            serviceState:
              canCarryDeadline(act.actKindName) &&
              !inPowerOn &&
              (!first || (signedOn !== null && signedOn >= recentFrom))
                ? "waiting"
                : null,
          })
          .onConflictDoNothing()
          .returning({ id: epepActs.id });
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
            saved?.id,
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
          reservedOn,
          epepJudge: judge ?? null,
          ...(panel && !proceeding.panel ? { panel: panel.slice(0, 120) } : {}),
          epepSyncedAt: new Date(),
          epepCheckedAt: new Date(),
          epepSyncError: null,
          epepFailCount: 0,
          updatedAt: new Date(),
        })
        .where(eq(caseProceedings.id, proceeding.id));
    });
    await tellClient(proceeding.projectId, proceeding.court ?? "", news);
    return { ok: true as const };
  } catch (cause) {
    // The portal is down: not this case's fault, so it is not counted and the last good reading stays as it is.
    if (cause instanceof EpepDownError) {
      await db
        .update(caseProceedings)
        .set({
          epepCheckedAt: new Date(Date.now() - syncEvery() + DOWN_RETRY_MS),
          ...(proceeding.epepSyncedAt == null
            ? {
                epepSyncError: `${cause.message} Ще опитаме пак автоматично.`,
              }
            : {}),
        })
        .where(eq(caseProceedings.id, proceeding.id));
      return { ok: false as const, down: true as const, error: cause.message };
    }
    const message =
      cause instanceof EpepError
        ? cause.message
        : "Неочаквана грешка при четенето от ЕПЕП.";
    if (!(cause instanceof EpepError)) console.error("[epep] sync", cause);
    await db
      .update(caseProceedings)
      .set({
        epepSyncError: message,
        epepCheckedAt: new Date(),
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
    .select({
      id: caseProceedings.id,
      projectId: caseProceedings.projectId,
      epepCourtId: caseProceedings.epepCourtId,
    })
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
        // It belonged to the case that was linked before.
        ...(proceeding.epepCourtId != null ? { reservedOn: null } : {}),
        epepSyncedAt: null,
        epepCheckedAt: null,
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

const dueWhere = (every: number) =>
  and(
    isNotNull(caseProceedings.epepCourtId),
    inArray(caseProceedings.status, ["pending", "suspended"]),
    lt(caseProceedings.epepFailCount, MAX_FAILURES),
    // Each failure in a row adds one more interval of waiting.
    sql`(${caseProceedings.epepCheckedAt} is null or ${caseProceedings.epepCheckedAt} < now() - (${every}::bigint * (${caseProceedings.epepFailCount} + 1)) * interval '1 millisecond')`,
  );

/** For /app/admin: is the reading keeping up. */
export async function getEpepHealth() {
  const [row] = await getDatabase()
    .select({
      linked: sql<number>`count(*)::int`,
      due: sql<number>`(count(*) filter (where ${dueWhere(syncEvery())}))::int`,
      stopped: sql<number>`(count(*) filter (where ${caseProceedings.epepFailCount} >= ${MAX_FAILURES}))::int`,
      oldest: sql<
        string | null
      >`min(coalesce(${caseProceedings.epepSyncedAt}, ${caseProceedings.updatedAt})) filter (where ${caseProceedings.epepFailCount} < ${MAX_FAILURES})`,
    })
    .from(caseProceedings)
    .where(
      and(
        isNotNull(caseProceedings.epepCourtId),
        inArray(caseProceedings.status, ["pending", "suspended"]),
      ),
    );
  return row!;
}

let running = false;

/**
 * Started every ten minutes between 06 and 20 (deploy/cron/loop.sh) and right after a bulk import. Reads the
 * cases that are due until the time is up: never read first, then the ones with a hearing in the next 14 days,
 * then the longest unread. Only one run at a time, so ЕПЕП gets at most one request a second from us.
 */
export async function runEpepSync(budgetMs = 8 * 60_000) {
  if (running) return { skipped: "running" as const };
  running = true;
  const until = Date.now() + budgetMs;
  const every = syncEvery();
  const db = getDatabase();
  let ok = 0;
  let failed = 0;
  let formed = 0;
  let checkedFilings = 0;
  let down = 0;
  const open = () => Date.now() < until && down < MAX_DOWN;
  try {
    // Filed claims waiting for their case number: few, asked twice a day.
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
              new Date(Date.now() - WEEKEND_EVERY_MS),
            ),
          ),
        ),
      )
      .orderBy(sql`${caseProceedings.epepFilingCheckedAt} asc nulls first`)
      .limit(20);
    for (const { id } of filings) {
      if (!open()) break;
      const result = await checkFiling(id);
      checkedFilings++;
      if (result.ok && result.formed) formed++;
    }
    // Small batches, so cases added during the run are taken in the same run.
    while (open()) {
      const due = await db
        .select({ id: caseProceedings.id })
        .from(caseProceedings)
        .where(dueWhere(every))
        .orderBy(
          sql`(${caseProceedings.epepCheckedAt} is null) desc`,
          sql`exists (select 1 from ${epepHearings} h where h.proceeding_id = ${caseProceedings.id} and not h.is_canceled and h.starts_at between now() and now() + interval '14 days') desc`,
          sql`${caseProceedings.epepCheckedAt} asc nulls first`,
        )
        .limit(10);
      if (!due.length) break;
      for (const { id } of due) {
        if (!open()) break;
        const result = await syncProceeding(id);
        if (result.ok) {
          ok++;
          down = 0;
        } else {
          failed++;
          down = "down" in result ? down + 1 : 0;
        }
      }
    }
    return {
      ok,
      failed,
      filings: checkedFilings,
      formed,
      stopped:
        down >= MAX_DOWN ? "portal" : Date.now() >= until ? "time" : null,
    };
  } finally {
    running = false;
  }
}
