import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { escapeHtml, sendEmail } from "@/lib/email/send";
import { getServerEnvironment } from "@/lib/env/server";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { currentRateKnown, refreshEcbRates } from "@/modules/interest/rates";
import { platformAdminEmails } from "@/modules/platform-admin/access";
import { lastFeedDay, runRegistryFeed } from "@/modules/registry/feed";

export const runtime = "nodejs";
export const maxDuration = 600;

function authorized(request: Request) {
  const secret = getServerEnvironment().CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/**
 * Daily at 06:40 Sofia time (deploy/cron/loop.sh): the ECB rate for a new half-year of legal interest, and the
 * Commercial Register's daily files from data.egov.bg for the companies in the law firms' cases. When a source
 * fails or goes quiet, the platform admins get one email that day.
 */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const today = sofiaTodayIso();
  const problems: string[] = [];

  const rates = await refreshEcbRates(today).catch((cause: unknown) => {
    problems.push(
      `Лихвата на ЕЦБ: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
    return null;
  });
  if (!(await currentRateKnown(today)))
    problems.push(
      "Няма лихвен процент за текущото полугодие: калкулаторът за лихва не смята за днешни дати.",
    );

  const feed = await runRegistryFeed().catch((cause: unknown) => {
    problems.push(
      `Търговски регистър (data.egov.bg): ${cause instanceof Error ? cause.message : String(cause)}`,
    );
    return null;
  });
  const last = await lastFeedDay();
  // The register publishes a working day's file one to three days later; a week of silence means it stopped.
  if (last && daysBetween(last.day, today) > 7)
    problems.push(
      `Последният прочетен ден от Търговския регистър е ${last.day.split("-").reverse().join(".")}.`,
    );

  const admins = platformAdminEmails();
  if (problems.length && admins.length) {
    const text = `Ежедневната проверка на правните данни в Pakto срещна проблем:\n\n${problems.map((item) => `• ${item}`).join("\n")}\n\nИзвестията за фирми и калкулаторът за лихва може да не са актуални, докато не се оправи.`;
    for (const to of admins)
      await sendEmail({
        kind: "reminder",
        retry: true,
        to,
        subject: "Pakto: проблем с данните от регистъра или ЕЦБ",
        text,
        html: `<p>Ежедневната проверка на правните данни в Pakto срещна проблем:</p><ul>${problems.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul><p>Известията за фирми и калкулаторът за лихва може да не са актуални, докато не се оправи.</p>`,
      }).catch((cause) => console.error("[legal-data] alarm", cause));
  }

  return NextResponse.json(
    { rates, feed, problems },
    { headers: { "Cache-Control": "no-store" } },
  );
}
