import "server-only";

import { eq, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import { outreachCampaigns, outreachRecipients } from "@/db/schema";
import { insideWindow, sentToday } from "./send";

export async function listOutreachCampaigns() {
  const db = getDatabase();
  const campaigns = await db
    .select()
    .from(outreachCampaigns)
    .orderBy(outreachCampaigns.createdAt);
  return Promise.all(
    campaigns.map(async (campaign) => {
      const [counts] = await db
        .select({
          pending: sql<number>`count(*) filter (where status in ('pending','sending'))::int`,
          sent: sql<number>`count(*) filter (where status = 'sent')::int`,
          bounced: sql<number>`count(*) filter (where status = 'bounced')::int`,
          unsub: sql<number>`count(*) filter (where status = 'unsub')::int`,
          skipped: sql<number>`count(*) filter (where status = 'skipped_invalid')::int`,
        })
        .from(outreachRecipients)
        .where(eq(outreachRecipients.campaignId, campaign.id));
      const today = await sentToday(campaign.id);
      const stats = counts ?? {
        pending: 0,
        sent: 0,
        bounced: 0,
        unsub: 0,
        skipped: 0,
      };
      const delivered = stats.sent + stats.bounced + stats.unsub;
      return {
        campaign,
        ...stats,
        today,
        total: delivered + stats.pending + stats.skipped,
        bounceShare: delivered ? stats.bounced / delivered : 0,
        inWindowNow: insideWindow(campaign),
        /** Sending days (Mon–Sat) left to send the rest at the daily limit (today's remainder included). */
        daysLeft: Math.ceil(
          (stats.pending + Math.min(today, campaign.dailyLimit)) /
            campaign.dailyLimit,
        ),
      };
    }),
  );
}

export type OutreachCampaignOverview = Awaited<
  ReturnType<typeof listOutreachCampaigns>
>[number];
