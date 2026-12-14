import "server-only";

import { asc, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import { legalInterestRates } from "@/db/schema";
import { halfYearStart, type LegalRate } from "@/lib/legal-interest";
import { sofiaTodayIso } from "@/lib/sofia-today";

/** ECB main refinancing operations, fixed rate, daily (ECB Data Portal, free, no key). */
const ECB_URL =
  "https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.MRR_FR.LEV?format=csvdata";
/** From 2026 the legal interest is the ECB rate plus 8 points (ПМС № 426/2014 as amended in ДВ бр. 115/2025). */
const ECB_MARGIN = 8;
const ECB_FIRST_PERIOD = "2026-01-01";

export async function listLegalRates(): Promise<LegalRate[]> {
  const rows = await getDatabase()
    .select()
    .from(legalInterestRates)
    .orderBy(asc(legalInterestRates.periodStart));
  return rows.map((row) => ({
    from: row.periodStart,
    base: Number(row.baseRate),
    margin: Number(row.margin),
    source: row.source,
  }));
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else current += char;
  }
  cells.push(current);
  return cells;
}

/** Day → rate, from the ECB CSV (columns TIME_PERIOD and OBS_VALUE). */
export function parseEcbCsv(csv: string) {
  const lines = csv.trim().split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? "");
  const dayColumn = header.indexOf("TIME_PERIOD");
  const valueColumn = header.indexOf("OBS_VALUE");
  if (dayColumn < 0 || valueColumn < 0)
    throw new Error("ECB CSV: no TIME_PERIOD or OBS_VALUE column");
  const values: { day: string; rate: number }[] = [];
  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const day = cells[dayColumn] ?? "";
    const rate = Number(cells[valueColumn]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(rate))
      values.push({ day, rate });
  }
  return values.sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Adds the half-years from 2026 that have started and have no rate yet, from the ECB rate in force on their
 * first day. Runs daily from the legal-data cron; a half-year is fixed once and never rewritten.
 */
export async function refreshEcbRates(today = sofiaTodayIso()) {
  const db = getDatabase();
  const known = new Set(
    (
      await db
        .select({ from: legalInterestRates.periodStart })
        .from(legalInterestRates)
    ).map((row) => row.from),
  );
  const wanted: string[] = [];
  for (
    let period = ECB_FIRST_PERIOD;
    period <= halfYearStart(today);
    period = nextHalfYear(period)
  ) {
    if (!known.has(period)) wanted.push(period);
  }
  if (!wanted.length) return { added: 0 };
  const start = shiftMonths(wanted[0]!, -3);
  const response = await fetch(`${ECB_URL}&startPeriod=${start}`, {
    headers: { Accept: "text/csv" },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`ECB: HTTP ${response.status}`);
  const values = parseEcbCsv(await response.text());
  let added = 0;
  for (const period of wanted) {
    const inForce = values.filter((value) => value.day <= period).at(-1);
    // The series has a value for every calendar day; one older than a month means the feed is broken.
    if (!inForce || inForce.day < shiftMonths(period, -1)) {
      throw new Error(`ECB: no rate in force on ${period}`);
    }
    await db
      .insert(legalInterestRates)
      .values({
        periodStart: period,
        baseRate: inForce.rate.toFixed(3),
        margin: ECB_MARGIN.toFixed(2),
        source: "ecb",
      })
      .onConflictDoNothing();
    added++;
  }
  return { added };
}

/** Whether today's half-year has its rate (the health check behind the admin alarm). */
export async function currentRateKnown(today = sofiaTodayIso()) {
  const [row] = await getDatabase()
    .select({ count: sql<number>`count(*)::int` })
    .from(legalInterestRates)
    .where(sql`${legalInterestRates.periodStart} = ${halfYearStart(today)}`);
  return (row?.count ?? 0) > 0;
}

function nextHalfYear(period: string) {
  const year = Number(period.slice(0, 4));
  return period.slice(5, 7) === "01" ? `${year}-07-01` : `${year + 1}-01-01`;
}

function shiftMonths(date: string, months: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 10);
}
