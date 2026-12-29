import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/env/server";
import {
  runCalendarReminders,
  runCostsReminders,
  runMorningDigests,
  runMorningPushes,
} from "@/modules/calendar/reminders";

export const runtime = "nodejs";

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
 * Called every minute by the cron container (deploy/cron/loop.sh): sends due calendar reminders and the reminder about the list of costs.
 * `?digest=1` (at 07:30 Sofia time) also sends the "Днес" notifications (law firms) and the "Днес и утре" morning emails.
 */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const reminders = await runCalendarReminders();
  const costs = await runCostsReminders();
  const morning = new URL(request.url).searchParams.get("digest") === "1";
  const today = morning ? await runMorningPushes() : null;
  const digest = morning ? await runMorningDigests() : null;
  return NextResponse.json(
    { reminders, costs, today, digest },
    { headers: { "Cache-Control": "no-store" } },
  );
}
