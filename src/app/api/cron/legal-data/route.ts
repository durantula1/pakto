import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { escapeHtml, sendEmail } from "@/lib/email/send";
import { getServerEnvironment } from "@/lib/env/server";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { currentRateKnown, refreshEcbRates } from "@/modules/interest/rates";
import { platformAdminEmails } from "@/modules/platform-admin/access";
import { runRegistryWatch } from "@/modules/registry/monitor";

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

/**
 * Daily at 06:40 Sofia time (deploy/cron/loop.sh): the ECB rate for a new half-year of legal interest, and the
 * companies in the law firms' cases, re-read from the Commercial Register's portal. When a source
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

  let registryProblem = false;
  const registry = await runRegistryWatch().catch((cause: unknown) => {
    registryProblem = true;
    problems.push(
      `Търговски регистър: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
    return null;
  });
  // Every read failed: the portal is down or refuses the server.
  if (registry && registry.failed && !registry.checked) {
    registryProblem = true;
    problems.push(
      `Търговски регистър (portal.registryagency.bg): нито една от ${registry.watched} фирми не се прочете. ${registry.errors[0] ?? ""}`.trim(),
    );
  }
  const ratesProblem = problems.length > (registryProblem ? 1 : 0);
  const affected = [
    registryProblem ? "известията за фирмите по делата" : null,
    ratesProblem ? "калкулаторът за лихва" : null,
  ]
    .filter(Boolean)
    .join(" и ");
  const consequence = `Докато не се оправи, може да не са актуални: ${affected}.`;

  const admins = platformAdminEmails();
  if (problems.length && admins.length) {
    const text = `Ежедневната проверка на правните данни в Pakto срещна проблем:\n\n${problems.map((item) => `• ${item}`).join("\n")}\n\n${consequence}`;
    for (const to of admins)
      await sendEmail({
        kind: "reminder",
        retry: true,
        to,
        subject: "Pakto: проблем с данните от регистъра или ЕЦБ",
        text,
        html: `<p>Ежедневната проверка на правните данни в Pakto срещна проблем:</p><ul>${problems.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul><p>${escapeHtml(consequence)}</p>`,
      }).catch((cause) => console.error("[legal-data] alarm", cause));
  }

  return NextResponse.json(
    { rates, registry, problems },
    { headers: { "Cache-Control": "no-store" } },
  );
}
