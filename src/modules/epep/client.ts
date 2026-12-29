import "server-only";

import { z } from "zod";

/**
 * Reads the public case lookup of ЕПЕП (https://ecase.justice.bg/Case): no sign-in, only what the portal shows
 * to everyone (names are initials there). There is no official API; these are the JSON calls the page makes
 * itself, so they can change without notice and every reader below fails with a readable message.
 */
const base = () =>
  (process.env.EPEP_BASE_URL ?? "https://ecase.justice.bg").replace(/\/$/, "");
const USER_AGENT = "Pakto/1.0 (+https://pakto.net)";
const MIN_GAP_MS = 1000;
const PAGE_SIZE = 50;
const MAX_PAGES = 6;

export class EpepError extends Error {}

/** The portal itself is not answering (or changed): nothing is wrong with the case that was asked for. */
export class EpepDownError extends EpepError {}

let lastCall = 0;
let cookie = "";
let cookieAt = 0;

async function gap() {
  const wait = lastCall + MIN_GAP_MS - Date.now();
  lastCall = Math.max(Date.now(), lastCall + MIN_GAP_MS);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

async function request(
  path: string,
  init: RequestInit & { retries?: number } = {},
) {
  let failure: unknown;
  for (let attempt = 0; attempt <= (init.retries ?? 2); attempt++) {
    if (attempt)
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    await gap();
    try {
      const response = await fetch(`${base()}${path}`, {
        ...init,
        headers: {
          "user-agent": USER_AGENT,
          accept: "application/json, text/html",
          ...(cookie ? { cookie } : {}),
          ...init.headers,
        },
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
      if (
        response.status === 429 ||
        response.status === 403 ||
        response.status >= 500
      )
        throw new EpepDownError(`ЕПЕП отговори с грешка ${response.status}.`);
      if (!response.ok)
        throw new EpepError(`ЕПЕП отказа заявката (${response.status}).`);
      return response;
    } catch (cause) {
      failure = cause;
    }
  }
  throw failure instanceof EpepError
    ? failure
    : new EpepDownError("ЕПЕП не отговаря в момента.");
}

/** The session cookie of the portal, taken from the lookup page; kept for ten minutes. */
async function warmUp() {
  if (cookie && Date.now() - cookieAt < 600_000) return;
  const response = await request("/Case", { headers: { accept: "text/html" } });
  const set = response.headers.getSetCookie?.() ?? [];
  cookie = set.map((item) => item.split(";")[0]).join("; ");
  cookieAt = Date.now();
}

async function post<T extends z.ZodType>(
  path: string,
  data: Record<string, unknown>,
  page: number,
  schema: T,
): Promise<z.infer<T>> {
  await warmUp();
  const response = await request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-requested-with": "XMLHttpRequest",
    },
    body: JSON.stringify({ data: JSON.stringify(data), page, size: PAGE_SIZE }),
  });
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    throw new EpepDownError(
      "ЕПЕП върна непознат формат. Страницата може да е променена.",
    );
  return parsed.data;
}

const pageOf = <T extends z.ZodType>(row: T) =>
  z.object({
    total_rows: z.number(),
    total_pages: z.number(),
    data: z.array(row),
  });

const caseRow = z.object({
  gid: z.string(),
  courtId: z.number(),
  courtName: z.string(),
  caseKindName: z.string(),
  regNumber: z.number(),
  regYear: z.number(),
  incommingNumber: z.number().nullish(),
  formationDate: z.string().nullish(),
  sideLeft: z.string().nullish(),
  sideRight: z.string().nullish(),
  judgeReporter: z.string().nullish(),
  departmentName: z.string().nullish(),
  panelName: z.string().nullish(),
  restrictedAccess: z.boolean().nullish(),
});
export type EpepCase = z.infer<typeof caseRow>;

export type EpepSearch = {
  courtId: number;
  /** Null looks in every kind: a number repeats across them, so several cases may come back. */
  caseKindId: number | null;
  regNumber: number;
  regYear: number;
};

/** Cases with this court, number and year, of one kind or (null) of any. */
export async function searchCases(query: EpepSearch): Promise<EpepCase[]> {
  const result = await post(
    "/Case/LoadData",
    {
      CourtId: String(query.courtId),
      CaseKindId: query.caseKindId ? String(query.caseKindId) : "-1",
      DocNumber: "",
      RegNumber: String(query.regNumber),
      RegYear: String(query.regYear),
      PrevNumber: "",
      PrevYear: "-1",
      ActKindId: "-1",
      ActNumber: "",
      ActYear: "-1",
      AssignedDocCourtId: "-1",
      AssignedDocNumber: "",
      AssignedDocYear: "-1",
      CheckMeInSides: false,
    },
    1,
    pageOf(caseRow),
  );
  // The lookup may match more loosely than asked: keep only the exact case.
  return result.data.filter(
    (item) =>
      item.regNumber === query.regNumber &&
      item.regYear === query.regYear &&
      item.courtId === query.courtId,
  );
}

export type EpepFilingSearch = {
  courtId: number;
  /** Optional: the court decides the kind when it forms the case. */
  caseKindId: number | null;
  docNumber: number;
  docYear: number;
};

/**
 * Cases formed from the document with this incoming number (входящ номер) in this court, the way the
 * public guide describes it: number and year of the document, no case number. Usually one, none until
 * the case is formed.
 */
export async function searchByIncoming(
  query: EpepFilingSearch,
): Promise<EpepCase[]> {
  const result = await post(
    "/Case/LoadData",
    {
      CourtId: String(query.courtId),
      CaseKindId: query.caseKindId ? String(query.caseKindId) : "-1",
      DocNumber: String(query.docNumber),
      RegNumber: "",
      RegYear: String(query.docYear),
      PrevNumber: "",
      PrevYear: "-1",
      ActKindId: "-1",
      ActNumber: "",
      ActYear: "-1",
      AssignedDocCourtId: "-1",
      AssignedDocNumber: "",
      AssignedDocYear: "-1",
      CheckMeInSides: false,
    },
    1,
    pageOf(caseRow),
  );
  return result.data.filter(
    (item) =>
      item.courtId === query.courtId &&
      (item.incommingNumber == null ||
        item.incommingNumber === query.docNumber),
  );
}

const hearingRow = z.object({
  gid: z.string(),
  date: z.string(),
  hearingType: z.string().nullish(),
  hearingResult: z.string().nullish(),
  isCanceled: z.boolean().nullish(),
  courtRoom: z.string().nullish(),
});
export type EpepHearing = z.infer<typeof hearingRow>;

const actRow = z.object({
  gid: z.string(),
  actKindName: z.string().nullish(),
  number: z.union([z.string(), z.number()]).nullish(),
  dateSigned: z.string().nullish(),
  dateInPower: z.string().nullish(),
});
export type EpepAct = z.infer<typeof actRow>;

async function allPages<T extends z.ZodType>(
  path: string,
  gid: string,
  row: T,
): Promise<z.infer<T>[]> {
  const rows: z.infer<T>[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await post(path, { gid, public: "True" }, page, pageOf(row));
    rows.push(...result.data);
    if (page >= result.total_pages) break;
  }
  return rows;
}

export const listHearings = (gid: string) =>
  allPages("/Case/HearingsLoadData", gid, hearingRow);
export const listActs = (gid: string) =>
  allPages("/Case/ActsLoadData", gid, actRow);

const MAX_ACT_BYTES = 19 * 1024 * 1024;

/**
 * The published text of an act (names already hidden by the court), or null while the court has not published
 * it: ЕПЕП then answers 200 with a short plain text instead of the PDF.
 */
export async function readActFile(gid: string): Promise<Uint8Array | null> {
  const response = await request(
    `/act/getactpublicfile?guid=${encodeURIComponent(gid)}`,
    { headers: { accept: "application/pdf" }, retries: 1 },
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  const pdf = String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
  return pdf && bytes.byteLength <= MAX_ACT_BYTES ? bytes : null;
}

export type EpepOption = { id: number; name: string };

/** The portal writes the names as HTML entities (&#x41E; or &amp;); the form needs the plain letters. */
export function decodeEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function options(html: string, field: string): EpepOption[] {
  const select =
    new RegExp(
      `<select[^>]*name="${field}"[^>]*>([\\s\\S]*?)</select>`,
      "i",
    ).exec(html)?.[1] ?? "";
  const found: EpepOption[] = [];
  for (const match of select.matchAll(
    /<option[^>]*value="(\d+)"[^>]*>([^<]*)<\/option>/gi,
  )) {
    const name = decodeEntities(match[2]!).trim();
    if (name) found.push({ id: Number(match[1]), name });
  }
  return found;
}

/** The courts and case kinds of the lookup form, with ЕПЕП's own numbers. */
export async function readLookupLists() {
  const response = await request("/Case", { headers: { accept: "text/html" } });
  const html = await response.text();
  const courts = options(html, "CourtId");
  const kinds = options(html, "CaseKindId");
  if (courts.length < 50 || kinds.length < 10)
    throw new EpepError("Не успяхме да прочетем списъка със съдилища от ЕПЕП.");
  return { courts, kinds };
}
