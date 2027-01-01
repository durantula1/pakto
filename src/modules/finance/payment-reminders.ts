import "server-only";

import { and, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  organizations,
  paymentInstallments,
  projects,
  timelineEvents,
} from "@/db/schema";
import { sofiaToday } from "@/modules/finance/queries";
import {
  loadReceivables,
  type Receivable,
} from "@/modules/finance/receivables";
import { sendClientEmail } from "@/modules/notifications/client";
import { formatCents } from "@/modules/projects/state";

const day = (value: string) => value.split("-").reverse().join(".");

/** One letter for the given unpaid installments of one project. False when there is no address or link. */
async function sendPaymentReminder(rows: Receivable[], organization: string) {
  const [first] = rows;
  if (!first) return false;
  const total = rows.reduce((sum, row) => sum + row.remainingMinor, 0n);
  const late = rows.every((row) => row.dueOn < sofiaToday());
  const amount = formatCents(total, first.currency);
  const facts = rows.map((row): [string, string] => [
    row.title,
    `${formatCents(row.remainingMinor, row.currency)}${row.hasDueDate ? `, срок ${day(row.dueOn)}` : ""}`,
  ]);
  const what = rows.length === 1 ? "вноската" : "вноските";
  const fee = rows.length === 1 ? "хонорара" : "хонорарите";
  return sendClientEmail(first.projectId, {
    subject: `Напомняне за плащане: ${amount}`,
    intro: `${organization} Ви напомня за ${what} по проекта. ${late ? "Срокът за плащане мина." : "Срокът за плащане е посочен по-долу."}`,
    facts,
    cta: "Вижте плащанията",
    outro: "Ако вече сте платили, не е нужно да правите нищо повече.",
    legal: {
      subject: `Напомняне за хонорар: ${amount}`,
      intro: `${organization} Ви напомня за ${fee} по делото.`,
      cta: "Вижте делото",
    },
    outsideCourt: {
      intro: `${organization} Ви напомня за ${fee} по казуса.`,
      cta: "Вижте казуса",
    },
  });
}

/** Marks the installments as reminded; returns only the ones nobody else has claimed since `before`. */
async function claim(ids: string[], now: Date, before: Date | null) {
  const rows = await getDatabase()
    .update(paymentInstallments)
    .set({ clientRemindedAt: now })
    .where(
      and(
        inArray(paymentInstallments.id, ids),
        before
          ? or(
              isNull(paymentInstallments.clientRemindedAt),
              lt(paymentInstallments.clientRemindedAt, before),
            )
          : isNull(paymentInstallments.clientRemindedAt),
      ),
    )
    .returning({ id: paymentInstallments.id });
  return new Set(rows.map((row) => row.id));
}

async function release(row: Receivable) {
  await getDatabase()
    .update(paymentInstallments)
    .set({ clientRemindedAt: row.remindedAt })
    .where(eq(paymentInstallments.id, row.id));
}

async function record(rows: Receivable[], userId: string | null) {
  const [first] = rows;
  if (!first) return;
  await getDatabase()
    .insert(timelineEvents)
    .values({
      organizationId: first.organizationId,
      projectId: first.projectId,
      actorType: userId ? "staff" : "system",
      actorId: userId,
      eventType: "payment_reminded",
      visibility: "internal",
      metadata: { title: rows.map((row) => row.title).join(", ") },
    });
}

/** "Напомни" next to an unpaid installment: at most one letter a day for each. */
export async function remindNow(
  row: Receivable,
  organization: string,
  userId: string,
): Promise<string | null> {
  const now = new Date();
  const claimed = await claim(
    [row.id],
    now,
    new Date(now.getTime() - 86_400_000),
  );
  if (!claimed.size)
    return "Клиентът вече получи напомняне през последните 24 часа.";
  const sent = await sendPaymentReminder([row], organization).catch((cause) => {
    console.error("[payment-reminder]", cause);
    return false;
  });
  if (!sent) {
    // Nothing went out, so the next try must not be told to wait a day.
    await release(row);
    return "Писмото не тръгна: клиентът няма имейл или активен линк, или порталът е изключен.";
  }
  await record([row], userId);
  return null;
}

/**
 * Daily: one letter per project for installments that stayed unpaid for the days the company chose. Each
 * installment is reminded once. Only those that reached the day within the last week: switching the reminder
 * on does not wake up years of old debts. A fee the client has not been shown yet is left alone.
 */
export async function runPaymentReminders(now = new Date()) {
  const db = getDatabase();
  const today = sofiaToday();
  const rows = await loadReceivables(
    and(
      eq(projects.status, "active"),
      inArray(
        projects.organizationId,
        db
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              gt(organizations.clientPaymentReminderDays, 0),
              eq(organizations.financeEnabled, true),
              ne(organizations.portalMode, "off"),
              isNull(organizations.closureRequestedAt),
            ),
          ),
      ),
    ),
  );
  if (!rows.length) return 0;
  const settings = new Map(
    (
      await db
        .select({
          id: organizations.id,
          name: organizations.name,
          vertical: organizations.vertical,
          days: organizations.clientPaymentReminderDays,
        })
        .from(organizations)
        .where(
          inArray(organizations.id, [
            ...new Set(rows.map((row) => row.organizationId)),
          ]),
        )
    ).map((row) => [row.id, row]),
  );
  const byProject = new Map<string, Receivable[]>();
  for (const row of rows) {
    const organization = settings.get(row.organizationId);
    if (!organization || row.remindedAt || row.claimed) continue;
    if (organization.vertical === "legal" && !row.known) continue;
    const late = Math.round(
      (Date.parse(today) - Date.parse(row.dueOn)) / 86_400_000,
    );
    if (late < organization.days || late > organization.days + 7) continue;
    byProject.set(row.projectId, [
      ...(byProject.get(row.projectId) ?? []),
      row,
    ]);
  }
  let sent = 0;
  for (const group of byProject.values()) {
    const claimed = await claim(
      group.map((row) => row.id),
      now,
      null,
    );
    const mine = group.filter((row) => claimed.has(row.id));
    const organization = settings.get(group[0]!.organizationId)!;
    if (!mine.length) continue;
    const ok = await sendPaymentReminder(mine, organization.name).catch(
      (cause) => {
        console.error("[payment-reminder]", cause);
        return false;
      },
    );
    if (ok) {
      sent++;
      await record(mine, null);
    } else for (const row of mine) await release(row);
  }
  return sent;
}
