import "server-only";

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { and, eq, inArray, ne, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import { outreachCampaigns, outreachRecipients } from "@/db/schema";
import { getServerEnvironment } from "@/lib/env/server";
import { enforceBounceLimit } from "./send";

const ADDRESS = /[\w.+%-]+@[\w.-]+\.\w+/g;
/** "Не", "No", "Unsubscribe", "Отписване" at the start of the reply, as a whole word. */
const UNSUBSCRIBE = /^(не|ne|no|unsub\w*|отпис\w*)(?![\p{L}])/iu;

export type MailboxCheck =
  | { ok: true; bounced: number; unsubscribed: number }
  | { ok: false; error: string };

/** The IMAP server of the same mailbox: smtp.hostinger.com → imap.hostinger.com. Not set up locally (Mailpit has no IMAP). */
function imapHost() {
  const { SMTP_HOST } = getServerEnvironment();
  return SMTP_HOST?.startsWith("smtp.")
    ? SMTP_HOST.replace(/^smtp\./, "imap.")
    : null;
}

/** Reads the mailbox for returned letters (marks them `bounced`) and "Не" replies (marks them `unsub`). Safe to repeat. */
export async function checkMailbox(campaignId: string): Promise<MailboxCheck> {
  const environment = getServerEnvironment();
  const host = imapHost();
  if (!host || !environment.SMTP_USER || !environment.SMTP_PASSWORD)
    return { ok: false, error: "Пощата не се чете на тази среда (няма IMAP)." };

  const db = getDatabase();
  const [campaign] = await db
    .select()
    .from(outreachCampaigns)
    .where(eq(outreachCampaigns.id, campaignId));
  if (!campaign) return { ok: false, error: "Няма такава кампания." };
  // A day back from the last check, so a letter that arrived during it is not missed.
  const since = new Date(
    (campaign.lastCheckAt?.getTime() ?? Date.now() - 3 * 86_400_000) -
      86_400_000,
  );
  await db
    .update(outreachCampaigns)
    .set({ lastCheckAt: new Date() })
    .where(eq(outreachCampaigns.id, campaignId));

  const client = new ImapFlow({
    host,
    port: 993,
    secure: true,
    auth: { user: environment.SMTP_USER, pass: environment.SMTP_PASSWORD },
    logger: false,
  });
  const bouncedAddresses = new Set<string>();
  const unsubscribed = new Set<string>();
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = (await client.search({ since }, { uid: true })) || [];
      for await (const message of client.fetch(
        uids,
        { source: true },
        { uid: true },
      )) {
        if (!message.source) continue;
        const mail = await simpleParser(message.source);
        const from = mail.from?.value[0]?.address?.toLowerCase() ?? "";
        const subject = (mail.subject ?? "").toLowerCase();
        const text = `${mail.text ?? ""}`;
        if (
          from.includes("mailer-daemon") ||
          from.includes("postmaster") ||
          /undeliver|failure|returned mail|недоставен/.test(subject)
        ) {
          // The delivery report lists the address that failed in its body and attachments.
          const report = [
            text,
            ...mail.attachments.map((a) => a.content.toString("utf8")),
          ].join("\n");
          for (const address of report.toLowerCase().match(ADDRESS) ?? [])
            bouncedAddresses.add(address);
          continue;
        }
        const auto = String(mail.headers.get("auto-submitted") ?? "");
        if (auto && auto !== "no") continue;
        const first = text
          .split("\n")
          .map((line) => line.trim())
          .find((line) => line && !line.startsWith(">"));
        if (from && first && UNSUBSCRIBE.test(first)) unsubscribed.add(from);
      }
    } finally {
      lock.release();
    }
    await client.logout();
  } catch (cause) {
    console.error("[outreach] imap", cause);
    return {
      ok: false,
      error: "Пощата не можа да се прочете. Провери паролата и опитай пак.",
    };
  }

  let bounced = 0;
  let unsubscribedCount = 0;
  if (bouncedAddresses.size) {
    const rows = await db
      .update(outreachRecipients)
      .set({ status: "bounced", lastError: "Върнато от пощата на получателя" })
      .where(
        and(
          eq(outreachRecipients.campaignId, campaignId),
          eq(outreachRecipients.status, "sent"),
          inArray(sql`lower(${outreachRecipients.email})`, [
            ...bouncedAddresses,
          ]),
        ),
      )
      .returning({ id: outreachRecipients.id });
    bounced = rows.length;
  }
  if (unsubscribed.size) {
    const rows = await db
      .update(outreachRecipients)
      .set({ status: "unsub" })
      .where(
        and(
          eq(outreachRecipients.campaignId, campaignId),
          ne(outreachRecipients.status, "unsub"),
          inArray(sql`lower(${outreachRecipients.email})`, [...unsubscribed]),
        ),
      )
      .returning({ id: outreachRecipients.id });
    unsubscribedCount = rows.length;
  }
  await enforceBounceLimit(campaign);
  return { ok: true, bounced, unsubscribed: unsubscribedCount };
}

/** Called by the cron: checks each campaign's mailbox at most once an hour. */
export async function checkDueMailboxes() {
  const campaigns = await getDatabase()
    .select({
      id: outreachCampaigns.id,
      lastCheckAt: outreachCampaigns.lastCheckAt,
    })
    .from(outreachCampaigns);
  for (const campaign of campaigns) {
    if (
      campaign.lastCheckAt &&
      Date.now() - campaign.lastCheckAt.getTime() < 3_600_000
    )
      continue;
    await checkMailbox(campaign.id);
  }
}
