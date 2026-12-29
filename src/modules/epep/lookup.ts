import "server-only";

import type { EpepCase } from "@/modules/epep/client";
import { searchCases } from "@/modules/epep/client";

const KEEP_MS = 30 * 60_000;
const MAX_ENTRIES = 5000;
const cache = new Map<string, { at: number; cases: EpepCase[] }>();

const keyOf = (courtId: number, regNumber: number, regYear: number) =>
  `${courtId}|${regNumber}|${regYear}`;

/**
 * Every case with this court, number and year, of any kind. Kept for half an hour, so saving a checked list does
 * not ask ЕПЕП again. The data is public, which is why one memory serves all firms.
 */
export async function lookupAnyKind(
  courtId: number,
  regNumber: number,
  regYear: number,
) {
  const key = keyOf(courtId, regNumber, regYear);
  const known = cache.get(key);
  if (known && Date.now() - known.at < KEEP_MS) return known.cases;
  const cases = await searchCases({
    courtId,
    caseKindId: null,
    regNumber,
    regYear,
  });
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(key, { at: Date.now(), cases });
  return cases;
}

/** ЕПЕП's own id of a case that was just looked up; null when it is not in memory (the first reading finds it). */
export function rememberedGid(
  courtId: number,
  regNumber: number,
  regYear: number,
  kindName: string,
) {
  return (
    cache
      .get(keyOf(courtId, regNumber, regYear))
      ?.cases.find((item) => item.caseKindName === kindName)?.gid ?? null
  );
}
