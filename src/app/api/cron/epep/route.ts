import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/env/server";
import { runEpepSync } from "@/modules/epep/sync";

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

/** Twice a day (07:10 and 13:10 Sofia time, deploy/cron/loop.sh): reads hearings and acts of the linked cases from ЕПЕП. */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await runEpepSync(100), {
    headers: { "Cache-Control": "no-store" },
  });
}
