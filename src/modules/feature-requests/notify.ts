import "server-only";

import { after } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  notificationPreferences,
  organizationMembers,
  profiles,
  staffNotifications,
} from "@/db/schema";
import { escapeHtml, sendEmail } from "@/lib/email/send";
import { getPublicEnvironment } from "@/lib/env/public";
import { emailEvents } from "@/modules/notifications/events";
import { notifyUsers } from "@/modules/notifications/staff";
import { platformAdminEmails } from "@/modules/platform-admin/access";
import {
  moduleLabels,
  requestCode,
  statusLabels,
  type FeatureRequestModule,
  type FeatureRequestStatus,
} from "./labels";

type Executor = Pick<ReturnType<typeof getDatabase>, "select" | "insert">;

async function activeMemberIds(db: Executor, organizationId: string) {
  const rows = await db
    .select({ userId: organizationMembers.userId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.status, "active"),
      ),
    );
  return rows.map((row) => row.userId);
}

type Change = {
  organizationId: string;
  requestId: string;
  title: string;
  status: FeatureRequestStatus;
  statusChanged: boolean;
  replyChanged: boolean;
  dueOn: string | null;
  releaseTitle: string | null;
  releaseWhere: string | null;
};

function shortDate(iso: string) {
  const [year, month, day] = iso.split("-");
  return `${day}.${month}.${year}`;
}

/**
 * Everyone in the company hears about a reply or a status change in the app. A release also goes out
 * by email (unless the person switched it off in Settings → Notifications) and appears in "what's new".
 */
export async function notifyRequestChange(db: Executor, change: Change) {
  if (!change.statusChanged && !change.replyChanged) return;
  const recipients = await activeMemberIds(db, change.organizationId);
  const href = `/app/requests/${change.requestId}`;
  if (change.statusChanged && change.status === "released") {
    const name = change.releaseTitle ?? change.title;
    const ids = await notifyUsers(db, recipients, {
      organizationId: change.organizationId,
      eventType: "feature_request_released",
      title: `„${name}“ е изпълнена`,
      body: change.releaseWhere ? `Къде е: ${change.releaseWhere}` : null,
      href,
    });
    after(() =>
      emailReleased(ids, name, change.releaseWhere).catch((cause) =>
        console.error("[feature-released]", cause),
      ),
    );
    return;
  }
  if (change.statusChanged) {
    await notifyUsers(db, recipients, {
      organizationId: change.organizationId,
      eventType: "feature_request_status",
      title: `„${change.title}“: ${statusLabels[change.status].toLowerCase()}`,
      body:
        change.status === "planned" && change.dueOn
          ? `Ще бъде готова до ${shortDate(change.dueOn)}.`
          : null,
      href,
    });
    return;
  }
  await notifyUsers(db, recipients, {
    organizationId: change.organizationId,
    eventType: "feature_request_reply",
    title: `Pakto отговори на „${change.title}“`,
    href,
  });
}

/** The release email, in "Вие" as Mitko asked: no who or when, only what is done and where to find it. */
async function emailReleased(
  notificationIds: string[],
  name: string,
  where: string | null,
) {
  if (!notificationIds.length) return;
  const db = getDatabase();
  const rows = await db
    .select({
      id: staffNotifications.id,
      href: staffNotifications.href,
      email: profiles.email,
      name: profiles.displayName,
      preference: notificationPreferences.email,
    })
    .from(staffNotifications)
    .innerJoin(
      profiles,
      and(
        eq(profiles.id, staffNotifications.userId),
        isNull(profiles.deletedAt),
      ),
    )
    .leftJoin(
      notificationPreferences,
      and(
        eq(notificationPreferences.userId, staffNotifications.userId),
        eq(
          notificationPreferences.organizationId,
          staffNotifications.organizationId,
        ),
        eq(notificationPreferences.eventType, staffNotifications.eventType),
      ),
    )
    .where(inArray(staffNotifications.id, notificationIds));
  const appUrl = getPublicEnvironment().NEXT_PUBLIC_APP_URL;
  const settings = `${appUrl}/app/settings/notifications`;
  for (const row of rows) {
    if (
      !row.email ||
      !(row.preference ?? emailEvents.feature_request_released.emailByDefault)
    )
      continue;
    const url = `${appUrl}${row.href ?? "/app/requests"}`;
    const greeting = row.name ? `Здравейте, ${row.name},` : "Здравейте,";
    await sendEmail({
      kind: "feature_released",
      retry: true,
      to: row.email,
      subject: "Pakto: желаната от Вас функционалност е изпълнена",
      text: `${greeting}\n\nЖеланата от Вас функционалност „${name}“ е изпълнена. От днес тя е достъпна в Pakto.${where ? `\n\nКъде е: ${where}` : ""}\n\nОтворете Pakto: ${url}\n\nБлагодарим, че ни писахте. Липсва ли Ви още нещо? Натиснете „Заяви функция“ в Pakto.\n\nИзвестията по имейл се настройват тук: ${settings}`,
      html:
        `<div style="max-width:600px;font-size:15px;line-height:1.5;color:#0b0b0b">` +
        `<p style="font-size:22px;font-weight:700;line-height:1.25;margin:0 0 16px">Желаната от Вас функционалност „${escapeHtml(name)}“ е изпълнена</p>` +
        `<p>${escapeHtml(greeting)}</p><p>от днес тя е достъпна в Pakto.</p>` +
        (where
          ? `<p style="border-left:4px solid #1d36ff;background:#eef0ff;padding:12px 16px"><b>Къде е:</b> ${escapeHtml(where)}</p>`
          : "") +
        `<p style="margin-top:20px"><a href="${url}" style="display:inline-block;padding:12px 20px;background:#1d36ff;color:#fff;text-decoration:none;font-weight:600">Отворете Pakto</a></p>` +
        `<p style="color:#6d6d68;font-size:13px">Благодарим, че ни писахте. Липсва ли Ви още нещо? Натиснете „Заяви функция“ в Pakto.</p>` +
        `<p style="color:#8f8d86;font-size:12px"><a href="${settings}" style="color:#8f8d86">Настройте</a> кои известия получавате по имейл.</p></div>`,
    }).catch((cause) => console.error("[feature-released]", row.id, cause));
  }
}

/** The platform admins hear about every new request by email, so the 3-working-day answer holds. */
export function emailAdminsAboutRequest(input: {
  requestId: string;
  number: number;
  title: string;
  body: string;
  module: FeatureRequestModule;
  organizationName: string;
  authorName: string;
  authorEmail: string | null;
}) {
  const admins = platformAdminEmails();
  if (!admins.length) return;
  after(async () => {
    const url = `${getPublicEnvironment().NEXT_PUBLIC_APP_URL}/app/admin/requests?id=${input.requestId}`;
    const code = requestCode(input.number);
    for (const to of admins) {
      await sendEmail({
        kind: "feature_request",
        retry: true,
        to,
        replyTo: input.authorEmail ?? undefined,
        subject: `${code} · ${input.organizationName}: ${input.title}`,
        text: `${input.organizationName} · ${input.authorName} · ${moduleLabels[input.module]}\n\n${input.title}\n\n${input.body}\n\n${url}`,
        html: `<div style="max-width:600px"><p style="color:#6d6d68;font-size:13px">${code} · ${escapeHtml(input.organizationName)} · ${escapeHtml(input.authorName)} · ${moduleLabels[input.module]}</p><p style="font-size:18px;font-weight:700">${escapeHtml(input.title)}</p><p style="white-space:pre-line">${escapeHtml(input.body)}</p><p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#1d36ff;color:#fff;text-decoration:none;font-weight:600">Отвори в Админ</a></p></div>`,
      }).catch((cause) => console.error("[feature-request-admin]", cause));
    }
  });
}
