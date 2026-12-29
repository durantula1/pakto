import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/env/server";
import { fetchActFiles } from "@/modules/epep/act-files";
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

/** Every ten minutes between 06:00 and 20:00 Sofia time (deploy/cron/loop.sh): reads the linked cases that are due from ЕПЕП, then the published acts. */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const started = Date.now();
  const sync = await runEpepSync();
  // The texts of the acts take what is left of the ten minutes, never the time of the reading itself.
  const files =
    "skipped" in sync || sync.stopped === "portal"
      ? null
      : await fetchActFiles(9 * 60_000 - (Date.now() - started));
  return NextResponse.json(
    { ...sync, files },
    { headers: { "Cache-Control": "no-store" } },
  );
}
