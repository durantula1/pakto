import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/env/server";
import { checkDueMailboxes } from "@/modules/outreach/mailbox";
import { runOutreachTick } from "@/modules/outreach/send";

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

/** Called every minute by the server cron: sends the next letters of a running campaign, and reads the mailbox once an hour. */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { sent } = await runOutreachTick();
  await checkDueMailboxes();
  return NextResponse.json(
    { sent },
    { headers: { "Cache-Control": "no-store" } },
  );
}
