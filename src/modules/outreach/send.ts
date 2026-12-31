import "server-only";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import nodemailer from "nodemailer";

import { getDatabase } from "@/db";
import { outreachCampaigns, outreachRecipients } from "@/db/schema";
import { getServerEnvironment } from "@/lib/env/server";

type Campaign = typeof outreachCampaigns.$inferSelect;

/** Over this share of returned letters (after at least MIN_SENT sent) the campaign stops by itself. */
const MAX_BOUNCE_SHARE = 0.1;
const MIN_SENT = 100;
/** A claimed address still `sending` after this long belongs to a crashed run and goes back to the queue. */
const CLAIM_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const BAD_LOCAL = /(^\.|\.$|\.\.)/;
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const sofiaParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Monday to Saturday, inside the campaign's hours (Europe/Sofia). */
export function insideWindow(campaign: Campaign, now = new Date()) {
  const parts = Object.fromEntries(
    sofiaParts.formatToParts(now).map((part) => [part.type, part.value]),
  );
  const hour = Number(parts.hour);
  const sunday = parts.weekday === "Sun";
  return (
    !sunday && hour >= campaign.windowStartHour && hour < campaign.windowEndHour
  );
}

/** Letters that left today (Sofia day), the count the daily limit is held against. */
export async function sentToday(campaignId: string) {
  const [row] = await getDatabase()
    .select({ count: sql<number>`count(*)::int` })
    .from(outreachRecipients)
    .where(
      and(
        eq(outreachRecipients.campaignId, campaignId),
        sql`${outreachRecipients.sentAt} >= (date_trunc('day', now() at time zone 'Europe/Sofia') at time zone 'Europe/Sofia')`,
      ),
    );
  return row?.count ?? 0;
}

/** Letters of every campaign in the last 24 hours: the ordinary email limit in send.ts counts them too. */
export async function outreachSentLast24h() {
  const [row] = await getDatabase()
    .select({ count: sql<number>`count(*)::int` })
    .from(outreachRecipients)
    .where(sql`${outreachRecipients.sentAt} > now() - interval '24 hours'`);
  return row?.count ?? 0;
}

export async function pauseCampaign(id: string, reason: string | null) {
  await getDatabase()
    .update(outreachCampaigns)
    .set({
      status: "paused",
      stopReason: reason,
      startAfter: null,
      updatedAt: new Date(),
    })
    .where(eq(outreachCampaigns.id, id));
}

/** Stops the campaign when too many letters came back. Returns true when it stopped. */
export async function enforceBounceLimit(campaign: Campaign) {
  const [row] = await getDatabase()
    .select({
      delivered: sql<number>`count(*) filter (where status in ('sent','bounced','unsub'))::int`,
      bounced: sql<number>`count(*) filter (where status = 'bounced')::int`,
    })
    .from(outreachRecipients)
    .where(eq(outreachRecipients.campaignId, campaign.id));
  const total = row?.delivered ?? 0;
  const share = total ? (row?.bounced ?? 0) / total : 0;
  if (total >= MIN_SENT && share > MAX_BOUNCE_SHARE) {
    await pauseCampaign(
      campaign.id,
      `Върнатите писма са ${(share * 100).toFixed(1)}% от изпратените (над 10%). Провери списъка, преди да пуснеш отново.`,
    );
    return true;
  }
  return false;
}

function permanentRefusal(error: { code?: string; responseCode?: number }) {
  const code = error.responseCode ?? 0;
  return error.code === "EENVELOPE" || [501, 550, 551, 553, 554].includes(code);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Another campaign already wrote to this address, got it back or was told "Не". */
async function contactedElsewhere(campaignId: string, email: string) {
  const [row] = await getDatabase()
    .select({ id: outreachRecipients.id })
    .from(outreachRecipients)
    .where(
      and(
        ne(outreachRecipients.campaignId, campaignId),
        eq(sql`lower(${outreachRecipients.email})`, email),
        inArray(outreachRecipients.status, ["sent", "bounced", "unsub"]),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Takes the next address in the list; two overlapping runs never get the same one. */
async function claimNext(campaignId: string) {
  const claimed = await getDatabase().execute<{
    id: string;
    email: string;
    attempts: number;
  }>(sql`
    update app.outreach_recipients set status = 'sending', claimed_at = now(), attempts = attempts + 1
    where id = (
      select id from app.outreach_recipients
      where campaign_id = ${campaignId} and status = 'pending'
      order by position limit 1 for update skip locked
    )
    returning id, email, attempts`);
  return [...claimed][0] ?? null;
}

/**
 * Starts the campaigns whose predecessor has sent its whole list. A predecessor that is only paused (by hand or for
 * bounces) still has addresses waiting, so nothing starts.
 */
async function startWaiting() {
  await getDatabase().execute(sql`
    update app.outreach_campaigns c set status = 'running', start_after = null, updated_at = now()
    from app.outreach_campaigns p
    where p.slug = c.start_after and c.status = 'paused'
      and exists (select 1 from app.outreach_recipients r where r.campaign_id = p.id)
      and not exists (select 1 from app.outreach_recipients r
        where r.campaign_id = p.id and r.status in ('pending', 'sending'))`);
}

/**
 * Run by the outreach cron every minute. In the campaign's window it sends a few letters (so the day's limit spreads
 * over the whole window, one letter about every minute, not in one burst) and then checks the bounce share.
 */
export async function runOutreachTick() {
  const db = getDatabase();
  await startWaiting();
  const campaigns = await db
    .select()
    .from(outreachCampaigns)
    .where(eq(outreachCampaigns.status, "running"));
  let sent = 0;
  for (const campaign of campaigns) {
    if (!insideWindow(campaign)) continue;
    // One run at a time: the gate is taken in the database, so a slow run is not overtaken by the next minute's.
    const [gate] = await db
      .update(outreachCampaigns)
      .set({ lastTickAt: new Date() })
      .where(
        and(
          eq(outreachCampaigns.id, campaign.id),
          sql`(${outreachCampaigns.lastTickAt} is null or ${outreachCampaigns.lastTickAt} < now() - interval '50 seconds')`,
        ),
      )
      .returning({ id: outreachCampaigns.id });
    if (!gate) continue;
    sent += await sendBatch(campaign);
    await enforceBounceLimit(campaign);
  }
  return { sent };
}

async function sendBatch(campaign: Campaign) {
  const db = getDatabase();
  const environment = getServerEnvironment();
  if (!environment.SMTP_HOST) return 0;

  await db
    .update(outreachRecipients)
    .set({ status: "pending" })
    .where(
      and(
        eq(outreachRecipients.campaignId, campaign.id),
        eq(outreachRecipients.status, "sending"),
        sql`${outreachRecipients.claimedAt} < now() - make_interval(mins => ${CLAIM_MINUTES})`,
      ),
    );

  const remaining = campaign.dailyLimit - (await sentToday(campaign.id));
  if (remaining <= 0) return 0;
  const windowMinutes = Math.max(
    1,
    (campaign.windowEndHour - campaign.windowStartHour) * 60 - 30,
  );
  const perTick = Math.min(
    remaining,
    Math.max(1, Math.ceil(campaign.dailyLimit / windowMinutes)),
  );

  const transport = nodemailer.createTransport({
    host: environment.SMTP_HOST,
    port: environment.SMTP_PORT,
    secure: environment.SMTP_PORT === 465,
    auth: environment.SMTP_USER
      ? { user: environment.SMTP_USER, pass: environment.SMTP_PASSWORD }
      : undefined,
  });
  let sent = 0;
  let failures = 0;
  try {
    while (sent < perTick) {
      const next = await claimNext(campaign.id);
      if (!next) {
        // Nothing left to send: the list is done.
        await pauseCampaign(campaign.id, "Списъкът е изпратен до края.");
        break;
      }
      const email = next.email.trim().toLowerCase();
      const local = email.split("@")[0] ?? "";
      if (!ADDRESS.test(email) || BAD_LOCAL.test(local)) {
        await markRecipient(next.id, {
          status: "skipped_invalid",
          lastError: "Невалиден адрес",
        });
        continue;
      }
      if (await contactedElsewhere(campaign.id, email)) {
        await markRecipient(next.id, {
          status: "skipped_invalid",
          lastError: "Вече писано или отказал се в друга кампания",
        });
        continue;
      }
      try {
        await transport.sendMail({
          from: environment.EMAIL_FROM,
          to: email,
          subject: campaign.subject,
          text: campaign.body,
          headers: {
            "List-Unsubscribe": `<mailto:${environment.SMTP_USER ?? "info@pakto.net"}?subject=Не>`,
          },
        });
        await markRecipient(next.id, { status: "sent", sentAt: new Date() });
        sent += 1;
        failures = 0;
        // About every 30–70 seconds when a minute holds more than one letter.
        if (sent < perTick) await wait(20_000 + Math.random() * 20_000);
      } catch (cause) {
        const error = (cause ?? {}) as {
          code?: string;
          responseCode?: number;
          response?: string;
          message?: string;
        };
        const log = [
          error.code,
          error.responseCode,
          error.response ?? error.message,
        ]
          .filter(Boolean)
          .join(" ")
          .slice(0, 300);
        console.error("[outreach]", log);
        if (error.code === "EAUTH" || error.responseCode === 535) {
          await markRecipient(next.id, { status: "pending", lastError: log });
          await pauseCampaign(
            campaign.id,
            "Пощата отказа входа. Провери SMTP паролата на сървъра.",
          );
          break;
        }
        if (permanentRefusal(error)) {
          await markRecipient(next.id, { status: "bounced", lastError: log });
          // A refused address is not a failure of the connection: the next one goes on.
          continue;
        }
        // The mailbox asked to wait (limit, 4xx) or the connection fell: back to the queue, the next minute tries again.
        const giveUp = next.attempts >= MAX_ATTEMPTS;
        await markRecipient(next.id, {
          status: giveUp ? "skipped_invalid" : "pending",
          lastError: log,
        });
        failures += 1;
        if (failures >= 3 || /limit|quota|too many|rate/i.test(log)) break;
      }
    }
  } finally {
    transport.close();
  }
  return sent;
}

async function markRecipient(
  id: string,
  values: Partial<typeof outreachRecipients.$inferInsert>,
) {
  await getDatabase()
    .update(outreachRecipients)
    .set({ ...values, claimedAt: null })
    .where(eq(outreachRecipients.id, id))
    .catch((cause) => console.error("[outreach] record", id, cause));
}
