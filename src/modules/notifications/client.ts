import "server-only";

import { after } from "next/server";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  organizations,
  projectContacts,
  projects,
  timelineEvents,
} from "@/db/schema";
import {
  escapeHtml,
  LEGAL_EMAIL_MARK,
  projectSubject,
  sendEmail,
} from "@/lib/email/send";
import { PHOTO_FOLDER } from "@/modules/documents/config";
import { isMatterOutsideCourt } from "@/modules/cases/queries";
import { getActivePortalLink } from "@/modules/change-portal/links";

export type ClientMessage = {
  subject: string;
  /** First paragraph; the greeting is added. */
  intro: string;
  /** Facts shown as a small table (label, value). */
  facts?: [string, string][];
  /** Closing line under the button. */
  outro?: string;
  cta?: string;
  /** Wording for a law firm's client, where it differs: the same facts, other words. */
  legal?: Partial<Omit<ClientMessage, "legal" | "outsideCourt">>;
  /** Wording for a matter outside court ("казус", not "дело"), over the legal one. */
  outsideCourt?: Partial<Omit<ClientMessage, "legal" | "outsideCourt">>;
};

/**
 * Emails the project's primary approver, after the response is sent. Used for what the client should
 * know without opening the portal: a withdrawn or canceled document, an expired one, a recorded payment,
 * a request to accept the work. Nothing is sent without an email address or an active link.
 */
export function emailClient(projectId: string, message: ClientMessage) {
  after(() =>
    sendClientEmail(projectId, message).catch((cause) =>
      console.error("[client-email]", cause),
    ),
  );
}

export async function sendClientEmail(
  projectId: string,
  message: ClientMessage,
) {
  const [contact] = await getDatabase()
    .select({
      id: projectContacts.id,
      name: projectContacts.name,
      email: projectContacts.email,
      organizationName: organizations.name,
      projectName: projects.name,
      vertical: organizations.vertical,
    })
    .from(projectContacts)
    .innerJoin(projects, eq(projects.id, projectContacts.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(
      and(
        eq(projectContacts.projectId, projectId),
        eq(projectContacts.isPrimary, true),
        eq(projectContacts.portalRole, "approver"),
        isNull(projectContacts.removedAt),
        ne(organizations.portalMode, "off"),
      ),
    )
    .limit(1);
  if (!contact?.email) return false;
  const url = await getActivePortalLink(projectId, contact.id);
  if (!url) return false;
  if (contact.vertical === "legal" && message.legal)
    message = { ...message, ...message.legal };
  if (
    contact.vertical === "legal" &&
    message.outsideCourt &&
    (await isMatterOutsideCourt(projectId))
  )
    message = { ...message, ...message.outsideCourt };
  const facts = message.facts ?? [];
  await sendEmail({
    kind: "client_notification",
    retry: true,
    to: contact.email,
    subject: projectSubject(contact.projectName, message.subject),
    text: `Здравейте, ${contact.name}!\n\n${message.intro}${facts.length ? `\n\n${facts.map(([label, value]) => `${label}: ${value}`).join("\n")}` : ""}\n\n${message.cta ?? "Отворете портала"}: ${url}${message.outro ? `\n\n${message.outro}` : ""}\n\n— ${contact.organizationName}`,
    html: `${contact.vertical === "legal" ? LEGAL_EMAIL_MARK : ""}<div style="max-width:600px"><p>Здравейте, ${escapeHtml(contact.name)}!</p><p>${escapeHtml(message.intro)}</p>${facts.length ? `<table style="border-collapse:collapse">${facts.map(([label, value]) => `<tr><td style="padding:4px 12px 4px 0;color:#6d6d68">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`).join("")}</table>` : ""}<p style="margin-top:20px"><a href="${url}" style="display:block;padding:14px 20px;background:#1d36ff;color:#fff;text-decoration:none;font-weight:600;text-align:center">${escapeHtml(message.cta ?? "Отворете портала")}</a></p>${message.outro ? `<p style="color:#6d6d68">${escapeHtml(message.outro)}</p>` : ""}<p style="color:#6d6d68">— ${escapeHtml(contact.organizationName)}</p></div>`,
  });
  return true;
}

const digestEvents = [
  "milestone_added",
  "milestone_moved",
  "milestone_removed",
  "milestone_status_changed",
  "milestones_from_offer_schedule",
  "work_status_changed",
  "document_uploaded",
] as const;
const stageStatus: Record<string, string> = {
  planned: "предстои",
  in_progress: "започна",
  completed: "завършен",
};
const workStatus: Record<string, string> = {
  not_started: "предстои",
  scheduled: "планирана",
  in_progress: "започна",
  completed: "завършена",
};
const day = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").reverse().join(".")
    : "";

/** One line per progress event, in the client's words. */
function digestLine(eventType: string, metadata: Record<string, unknown>) {
  const title =
    typeof metadata.title === "string" ? `„${metadata.title}“` : "Етап";
  switch (eventType) {
    case "milestone_added":
      return `Нов етап ${title}, срок ${day(metadata.dueOn)}`;
    case "milestone_moved":
      return `${title} е преместен от ${day(metadata.previousDueOn)} на ${day(metadata.dueOn)}${typeof metadata.reason === "string" && metadata.reason ? ` (${metadata.reason})` : ""}`;
    case "milestone_removed":
      return `${title} е премахнат от графика`;
    case "milestone_status_changed":
      return `${title}: ${stageStatus[String(metadata.status)] ?? String(metadata.status)}`;
    case "milestones_from_offer_schedule":
      return `Графикът на работата е с дати (${String(metadata.count ?? "")} етапа)`;
    case "work_status_changed":
      return `Допълнителната работа: ${workStatus[String(metadata.workStatus)] ?? String(metadata.workStatus)}`;
    default:
      return null;
  }
}

/**
 * Daily: one email per client covering every active project with news since the last one
 * (stages added, moved, started, finished, new photos of the work), one section per project. Each project keeps its own
 * watermark (`client_digest_at`). Decisions, payments and documents have their own immediate emails.
 */
export async function sendClientDigests(now = new Date()) {
  const db = getDatabase();
  const rows = await db
    .select({
      projectId: timelineEvents.projectId,
      eventType: timelineEvents.eventType,
      metadata: timelineEvents.metadata,
      createdAt: timelineEvents.createdAt,
    })
    .from(timelineEvents)
    .innerJoin(projects, eq(projects.id, timelineEvents.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(
      and(
        eq(projects.status, "active"),
        eq(organizations.clientScheduleDigestEnabled, true),
        ne(organizations.portalMode, "off"),
        eq(timelineEvents.visibility, "client"),
        eq(timelineEvents.actorType, "staff"),
        inArray(timelineEvents.eventType, [...digestEvents]),
        // Of the files only a company's photos of the work are news here.
        or(
          ne(timelineEvents.eventType, "document_uploaded"),
          and(
            ne(organizations.vertical, "legal"),
            sql`${timelineEvents.metadata} ->> 'folder' = ${PHOTO_FOLDER}`,
          ),
        ),
        gt(
          timelineEvents.createdAt,
          sql`coalesce(${projects.clientDigestAt}, ${projects.createdAt})`,
        ),
        lte(timelineEvents.createdAt, now),
      ),
    )
    .orderBy(asc(timelineEvents.createdAt))
    .limit(2000);
  const byProject = new Map<string, string[]>();
  const photos = new Map<string, number>();
  for (const row of rows) {
    // A photo of the work is a count, not a line each.
    if (row.eventType === "document_uploaded") {
      photos.set(row.projectId, (photos.get(row.projectId) ?? 0) + 1);
      continue;
    }
    const line = digestLine(
      row.eventType,
      (row.metadata ?? {}) as Record<string, unknown>,
    );
    if (line)
      byProject.set(row.projectId, [
        ...(byProject.get(row.projectId) ?? []),
        line,
      ]);
  }
  const onlyPhotos = (projectId: string) =>
    photos.has(projectId) && byProject.get(projectId)?.length === 1;
  for (const [projectId, count] of photos)
    byProject.set(projectId, [
      ...(byProject.get(projectId) ?? []),
      count === 1
        ? "Нова снимка от работата"
        : `${count} нови снимки от работата`,
    ]);
  if (!byProject.size) return 0;

  // Who reads each project: its primary approver, grouped by the client behind them.
  const readers = await db
    .select({
      projectId: projects.id,
      projectName: projects.name,
      contactId: projectContacts.id,
      clientId: projectContacts.clientId,
      name: projectContacts.name,
      email: projectContacts.email,
      verified: projectContacts.emailVerifiedAt,
      organizationName: organizations.name,
    })
    .from(projectContacts)
    .innerJoin(projects, eq(projects.id, projectContacts.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(
      and(
        inArray(projectContacts.projectId, [...byProject.keys()]),
        eq(projectContacts.isPrimary, true),
        eq(projectContacts.portalRole, "approver"),
        isNull(projectContacts.removedAt),
      ),
    );
  const byClient = new Map<string, typeof readers>();
  for (const reader of readers) {
    if (!reader.email) continue;
    byClient.set(reader.clientId, [
      ...(byClient.get(reader.clientId) ?? []),
      reader,
    ]);
  }

  let sent = 0;
  for (const group of byClient.values()) {
    const sections: {
      name: string;
      lines: string[];
      url: string;
      photosOnly: boolean;
    }[] = [];
    for (const reader of group) {
      // Claimed first, so a second run of the job does not send the same news again.
      const [claimed] = await db
        .update(projects)
        .set({ clientDigestAt: now })
        .where(
          and(
            eq(projects.id, reader.projectId),
            or(
              isNull(projects.clientDigestAt),
              ne(projects.clientDigestAt, now),
            ),
          ),
        )
        .returning({ id: projects.id });
      if (!claimed) continue;
      const url = await getActivePortalLink(reader.projectId, reader.contactId);
      if (url)
        sections.push({
          name: reader.projectName,
          lines: byProject.get(reader.projectId) ?? [],
          url,
          photosOnly: onlyPhotos(reader.projectId),
        });
    }
    if (!sections.length) continue;
    // A confirmed address wins when the client's projects hold different ones.
    const to =
      group.find((reader) => reader.verified)?.email ?? group[0]!.email!;
    const { name, organizationName } = group[0]!;
    const single = sections.length === 1 ? sections[0]! : null;
    const shownLines = (lines: string[]) => lines.slice(-12);
    const more = (lines: string[]) =>
      lines.length > 12
        ? `И още ${lines.length - 12} промени — вижте ги в портала.`
        : "";
    const text = sections
      .map(
        (section) =>
          `${sections.length > 1 ? `${section.name}\n` : ""}${shownLines(
            section.lines,
          )
            .map((line) => `• ${line}`)
            .join(
              "\n",
            )}${more(section.lines) ? `\n${more(section.lines)}` : ""}\n${section.photosOnly ? "Вижте снимките" : "Вижте проекта"}: ${section.url}`,
      )
      .join("\n\n");
    const html = sections
      .map(
        (section) =>
          `${sections.length > 1 ? `<p style="margin:20px 0 4px;font-weight:600">${escapeHtml(section.name)}</p>` : ""}<ul style="margin:0;padding-left:20px">${shownLines(
            section.lines,
          )
            .map((line) => `<li style="margin:4px 0">${escapeHtml(line)}</li>`)
            .join(
              "",
            )}</ul>${more(section.lines) ? `<p style="color:#6d6d68">${escapeHtml(more(section.lines))}</p>` : ""}<p style="margin:12px 0 0"><a href="${section.url}" style="display:inline-block;padding:10px 16px;background:#1d36ff;color:#fff;text-decoration:none;font-weight:600">${section.photosOnly ? "Вижте снимките" : "Вижте проекта"}</a></p>`,
      )
      .join("");
    const subject = single
      ? projectSubject(
          single.name,
          single.photosOnly ? "Нови снимки от работата" : "Новости по работата",
        )
      : `Новости по проектите Ви (${sections.length})`;
    const intro = single
      ? "Ето какво ново има по работата от последното ни писмо:"
      : "Ето какво ново има по проектите Ви от последното ни писмо:";
    try {
      await sendEmail({
        kind: "client_digest",
        retry: true,
        to,
        subject,
        text: `Здравейте, ${name}!\n\n${intro}\n\n${text}\n\n— ${organizationName}`,
        html: `<div style="max-width:600px"><p>Здравейте, ${escapeHtml(name)}!</p><p>${escapeHtml(intro)}</p>${html}<p style="color:#6d6d68;margin-top:20px">— ${escapeHtml(organizationName)}</p></div>`,
      });
      sent++;
    } catch (cause) {
      console.error("[client-digest]", cause);
    }
  }
  return sent;
}
