export type HeldHearing = {
  gid: string;
  /** The day in Sofia, ISO. */
  date: string;
  type: string | null;
  result: string | null;
  canceled: boolean;
};
export type SignedAct = {
  gid: string;
  kind: string | null;
  signedOn: string | null;
};

const isOpen = (item: HeldHearing) =>
  !item.canceled && /^\s*открит/i.test(item.type ?? "");
/** The courts write "Обявено за решаване", "С решение по чл. 235 ГПК" or "С решение". */
const isReserved = (item: HeldHearing) =>
  /обявено за решаване|^\s*с решение/i.test(item.result ?? "");
const isJudgment = (act: SignedAct) =>
  /^\s*(решение|присъда)/i.test(act.kind ?? "");

/** The day of the last open hearing when it ended with the case left for decision and no judgment followed. */
export function reservedFrom(
  hearings: HeldHearing[],
  acts: SignedAct[],
): string | null {
  const last = hearings
    .filter(isOpen)
    .sort((x, y) => y.date.localeCompare(x.date))[0];
  if (!last || !isReserved(last)) return null;
  return judgedSince(acts, last.date) ? null : last.date;
}

const judgedSince = (acts: SignedAct[], day: string) =>
  acts.some((act) => isJudgment(act) && act.signedOn && act.signedOn >= day);

/**
 * "Обявено за решаване" after a reading. ЕПЕП has a say only when something in it changed since the last
 * reading, so a date the lawyer set or removed by hand stays until the court adds something new.
 */
export function nextReserved(
  current: string | null,
  before: { hearings: HeldHearing[]; acts: SignedAct[] },
  after: { hearings: HeldHearing[]; acts: SignedAct[] },
): string | null {
  const was = reservedFrom(before.hearings, before.acts);
  const now = reservedFrom(after.hearings, after.acts);
  if (now && now !== was) return now;
  if (!current) return null;
  // The court took its result back.
  if (was && !now && current === was) return null;
  const knownActs = new Set(before.acts.map((act) => act.gid));
  const knownDays = new Map(before.hearings.map((item) => [item.gid, item]));
  const judged = judgedSince(
    after.acts.filter((act) => !knownActs.has(act.gid)),
    current,
  );
  const heardAgain = after.hearings.some(
    (item) =>
      isOpen(item) &&
      item.date > current &&
      knownDays.get(item.gid)?.date !== item.date,
  );
  return judged || heardAgain ? null : current;
}
