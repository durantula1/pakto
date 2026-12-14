/**
 * Законна лихва and court fees the Bulgarian way. Pure functions, used by the calculator in the case file.
 *
 * Legal interest (чл. 86 ЗЗД, ПМС № 426/2014): the yearly rate is fixed for each half-year from the reference
 * rate in force on 1 January and 1 July. Until 31.12.2025 the reference was the БНБ base rate (ОЛП) plus
 * 10 points; from 01.01.2026 (ПМС № 347/2025, ДВ бр. 115/2025) it is the ECB main refinancing rate plus 8 points.
 * One day of delay costs 1/360 of the yearly rate.
 *
 * State fees follow the Тарифа за държавните такси по ГПК in euro since 01.01.2026; filing through ЕПЕП takes
 * 15 % off (чл. 73, ал. 4 ГПК).
 */

/** Leva per euro, fixed by the euro changeover law. */
export const BGN_PER_EUR = 1.95583;

/** The yearly legal interest rate of one half-year. */
export type LegalRate = {
  /** First day of the half-year, "YYYY-01-01" or "YYYY-07-01". */
  from: string;
  /** The reference rate in force that day, in percent. */
  base: number;
  /** Points over the reference: 10 until 2025, 8 from 2026. */
  margin: number;
  source: "bnb" | "ecb";
};

export type InterestSegment = {
  from: string;
  to: string;
  days: number;
  /** Yearly rate used for these days, in percent. */
  rate: number;
  interest: number;
};

export type InterestResult = {
  days: number;
  interest: number;
  segments: InterestSegment[];
};

const DAY = 86_400_000;

function toDay(date: string) {
  return Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  );
}

function fromDay(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

export function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && fromDay(toDay(value)) === value;
}

/** The half-year a day falls in, as its first day. */
export function halfYearStart(date: string) {
  const month = Number(date.slice(5, 7));
  return `${date.slice(0, 4)}-${month < 7 ? "01" : "07"}-01`;
}

/** Rounded to the cent, half away from zero, the way amounts are written in a claim. */
export function roundCents(value: number) {
  return (Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-9)) / 100;
}

/**
 * Legal interest on `principal` for every day from `from` to `to`, both included. Each half-year uses its own
 * rate. Throws in Bulgarian when a date is wrong or a half-year has no known rate.
 */
export function computeLegalInterest(
  rates: LegalRate[],
  principal: number,
  from: string,
  to: string,
): InterestResult {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new Error("Провери датите.");
  if (to < from) throw new Error("Крайната дата е преди началната.");
  if (!(principal > 0)) throw new Error("Въведи сума над нула.");
  const byStart = new Map(rates.map((rate) => [rate.from, rate]));
  const segments: InterestSegment[] = [];
  let cursor = toDay(from);
  const end = toDay(to);
  while (cursor <= end) {
    const start = halfYearStart(fromDay(cursor));
    const rate = byStart.get(start);
    if (!rate) {
      throw new Error(
        start < "2005-01-01"
          ? "Калкулаторът смята от 01.01.2005 нататък."
          : `Още няма лихвен процент за полугодието от ${start.split("-").reverse().join(".")}.`,
      );
    }
    const month = Number(start.slice(5, 7));
    const next =
      month === 1
        ? Date.UTC(Number(start.slice(0, 4)), 6, 1)
        : Date.UTC(Number(start.slice(0, 4)) + 1, 0, 1);
    const last = Math.min(end, next - DAY);
    const days = Math.round((last - cursor) / DAY) + 1;
    const yearly = rate.base + rate.margin;
    const interest = (principal * yearly * days) / 36_000;
    segments.push({
      from: fromDay(cursor),
      to: fromDay(last),
      days,
      rate: Math.round(yearly * 1000) / 1000,
      interest: roundCents(interest),
    });
    cursor = last + DAY;
  }
  // The total is the sum of the rows as shown, so the half-years add up to it in the claim.
  return {
    days: segments.reduce((sum, item) => sum + item.days, 0),
    interest: roundCents(
      segments.reduce((sum, item) => sum + item.interest, 0),
    ),
    segments,
  };
}

export type FeeKind =
  "claim" | "order" | "appeal" | "cassation" | "private_appeal";

export type FeeOption = { value: FeeKind; label: string; basis: string };

export const feeOptions: FeeOption[] = [
  {
    value: "claim",
    label: "Искова молба (осъдителен иск)",
    basis: "чл. 1 от Тарифата: 4 % от цената на иска, най-малко 25,56 €",
  },
  {
    value: "order",
    label: "Заявление за заповед за изпълнение (чл. 410 или 417 ГПК)",
    basis: "чл. 12 от Тарифата: 2 % от интереса, най-малко 12,78 €",
  },
  {
    value: "appeal",
    label: "Въззивна жалба",
    basis:
      "чл. 18, ал. 1 от Тарифата: половината от таксата за първата инстанция",
  },
  {
    value: "cassation",
    label: "Касационна жалба",
    basis:
      "чл. 18, ал. 2 от Тарифата: 15,34 € при подаване, и половината от таксата за първата инстанция, ако се допусне",
  },
  {
    value: "private_appeal",
    label: "Частна жалба",
    basis: "чл. 19 от Тарифата: 7,67 €",
  },
];

export type FeeResult = {
  /** What is paid now. */
  now: number;
  /** For a cassation appeal: what is paid later, if the appeal is admitted. */
  later: number | null;
  basis: string;
};

/**
 * The state fee for a money claim of `amount` euro. The minimum applies before the 15 % reduction for filing
 * through ЕПЕП, as the courts' tables apply it.
 */
export function computeStateFee(
  kind: FeeKind,
  amount: number,
  electronic: boolean,
): FeeResult {
  const factor = electronic ? 0.85 : 1;
  const claimFee = Math.max(amount * 0.04, 25.56);
  const basis = feeOptions.find((item) => item.value === kind)!.basis;
  switch (kind) {
    case "claim":
      return { now: roundCents(claimFee * factor), later: null, basis };
    case "order":
      return {
        now: roundCents(Math.max(amount * 0.02, 12.78) * factor),
        later: null,
        basis,
      };
    case "appeal":
      return { now: roundCents((claimFee / 2) * factor), later: null, basis };
    case "cassation":
      return {
        now: roundCents(15.34 * factor),
        later: roundCents((claimFee / 2) * factor),
        basis,
      };
    case "private_appeal":
      return { now: roundCents(7.67 * factor), later: null, basis };
  }
}
