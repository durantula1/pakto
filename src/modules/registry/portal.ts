import "server-only";

import { eq } from "drizzle-orm";

import { getDatabase } from "@/db";
import { registryCompanies, type RegistryStatus } from "@/db/schema";
import { isValidEik, normalizeEik } from "@/lib/eik";

/**
 * Company lookup by ЕИК in the Commercial Register. The register has no official API: this reads the JSON the
 * public portal (portal.registryagency.bg) loads for a company page, one request per lookup, and keeps the
 * result in registry_companies so a company is fetched at most once a day. If the portal fails, VIES (the
 * EU VAT register, official and free) still gives the name and address of a VAT-registered company.
 */

const PORTAL = "https://portal.registryagency.bg/CR/api/Deeds/";
const VIES = "https://ec.europa.eu/taxation_customs/vies/rest-api/ms/BG/vat/";
const FRESH_MS = 24 * 3_600_000;

export type CompanyInfo = {
  eik: string;
  name: string;
  legalForm: string | null;
  seat: string | null;
  managers: string[];
  status: RegistryStatus;
  source: "registry" | "vies";
};

type PortalField = {
  fieldIdent?: string;
  htmlData?: string;
  fieldOperation?: number;
};
type PortalDeed = {
  deedStatus?: number;
  companyName?: string;
  fullName?: string;
  companyNameSuffixFlag?: number;
  sections?: {
    nameCode?: string;
    subDeeds?: {
      subUICType?: number;
      groups?: { fields?: PortalField[] }[];
    }[];
  }[];
};

const entities: Record<string, string> = {
  quot: '"',
  amp: "&",
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

export function decodeEntities(value: string) {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, code: string) => {
      if (code[0] === "#")
        return String.fromCodePoint(
          code[1]?.toLowerCase() === "x"
            ? parseInt(code.slice(2), 16)
            : parseInt(code.slice(1), 10),
        );
      return entities[code.toLowerCase()] ?? match;
    },
  );
}

/** The portal's HTML snippet as plain lines, one record per entry. */
export function htmlRecords(html: string) {
  return html
    .split(/<hr[^>]*>/i)
    .map((record) =>
      decodeEntities(
        record
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<\/p>/gi, "\n")
          .replace(/<[^>]+>/g, ""),
      )
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length);
}

/** "Държава: БЪЛГАРИЯ / Област: … / Населено място: гр. София, п.к. 1000 / р-н Средец / бул./ул. …" → one line. */
export function seatLine(lines: string[]) {
  const parts: string[] = [];
  let foreign: string | null = null;
  for (const line of lines) {
    const country = line.match(/^Държава:\s*(.+)$/i);
    if (country) {
      if (!/^българия$/i.test(country[1]!.trim())) foreign = country[1]!.trim();
      continue;
    }
    if (/^(Област|Община):/i.test(line)) continue;
    if (
      /^(Телефон|Факс|Адрес на електронна поща|Интернет страница|E-?mail)/i.test(
        line,
      )
    )
      continue;
    const place = line.match(/^Населено място:\s*(.+)$/i);
    if (place) {
      parts.push(place[1]!.trim());
      continue;
    }
    parts.push(
      line
        .replace(/^бул\.\/ул\.\s*/i, "")
        .replace(
          /[,;]?\s*(Телефон|Факс|Адрес на електронна поща|Интернет страница|E-?mail):.*$/i,
          "",
        )
        .trim(),
    );
  }
  if (foreign) parts.push(foreign);
  return parts.filter(Boolean).join(", ") || null;
}

/** A person's entry: "ИМЕ ФАМИЛИЯ, Държава: БЪЛГАРИЯ" → "ИМЕ ФАМИЛИЯ". */
function personName(lines: string[]) {
  const first = lines[0] ?? "";
  return first.replace(/,\s*Държава:.*$/i, "").trim() || null;
}

export function parsePortalDeed(eik: string, deed: PortalDeed): CompanyInfo {
  const fields = new Map<string, string[][]>();
  const sections = new Set<string>();
  for (const section of deed.sections ?? []) {
    for (const sub of section.subDeeds ?? []) {
      // Branches (type 3) have their own managers and seats; they are not the company.
      if (sub.subUICType === 3) continue;
      let filled = false;
      for (const group of sub.groups ?? []) {
        for (const field of group.fields ?? []) {
          if (
            !field.fieldIdent ||
            field.fieldOperation === 2 ||
            !field.htmlData
          )
            continue;
          const records = htmlRecords(field.htmlData);
          if (!records.length) continue;
          filled = true;
          fields.set(field.fieldIdent, [
            ...(fields.get(field.fieldIdent) ?? []),
            ...records,
          ]);
        }
      }
      if (filled && section.nameCode) sections.add(section.nameCode);
    }
  }
  const has = (ident: string) => Boolean(fields.get(ident)?.length);
  let status: RegistryStatus = "active";
  if (deed.deedStatus === 3 || has("00270")) status = "deleted";
  else if (
    deed.companyNameSuffixFlag === 2 ||
    ["09010", "09100", "09080"].some(has) ||
    sections.has("CR_GL_INSOLVENCY_L")
  )
    status = "insolvency";
  else if (
    deed.companyNameSuffixFlag === 1 ||
    has("00260") ||
    has("05020") ||
    sections.has("CR_APP_LIQUIDATION_L")
  )
    status = "liquidation";

  const name = decodeEntities(
    (deed.fullName ?? deed.companyName ?? "").replace(/<[^>]+>/g, ""),
  )
    .replace(
      /\s*-\s*(Заличен търговец\/ЮЛНЦ|в ликвидация|в несъстоятелност)\s*$/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  const managers = ["00070", "00100", "00103", "05020"]
    .flatMap((ident) => fields.get(ident) ?? [])
    .map(personName)
    .filter((value): value is string => Boolean(value));
  return {
    eik,
    name: name || eik,
    legalForm: fields.get("00030")?.[0]?.[0] ?? null,
    seat: seatLine(fields.get("00050")?.[0] ?? []),
    managers: [...new Set(managers)],
    status,
    source: "registry",
  };
}

/** One company straight from the portal, or null for an unknown ЕИК. Throws "…HTTP 429" when rate-limited. */
export async function fromPortal(eik: string): Promise<CompanyInfo | null> {
  const response = await fetch(`${PORTAL}${eik}`, {
    // Node's default "Accept-Language: *" makes the portal answer 500.
    headers: {
      Accept: "application/json",
      "Accept-Language": "bg",
      "User-Agent": "Pakto",
    },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`Търговски регистър: HTTP ${response.status}`);
  const body = await response.text();
  // An unknown or invalid ЕИК comes back as 200 with an empty body.
  if (!body.trim()) return null;
  return parsePortalDeed(eik, JSON.parse(body) as PortalDeed);
}

async function fromVies(eik: string): Promise<CompanyInfo | null> {
  const response = await fetch(`${VIES}${eik}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`VIES: HTTP ${response.status}`);
  const data = (await response.json()) as {
    isValid?: boolean;
    name?: string;
    address?: string;
  };
  if (!data.isValid || !data.name || data.name === "---") return null;
  return {
    eik,
    name: data.name.trim(),
    legalForm: null,
    seat: data.address?.replace(/\s+/g, " ").trim() || null,
    managers: [],
    status: "unknown",
    source: "vies",
  };
}

async function remember(info: CompanyInfo) {
  await getDatabase()
    .insert(registryCompanies)
    .values({
      eik: info.eik,
      name: info.name,
      legalForm: info.legalForm,
      seat: info.seat,
      managers: info.managers,
      status: info.status,
      checkedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: registryCompanies.eik,
      set: {
        name: info.name,
        legalForm: info.legalForm,
        seat: info.seat,
        managers: info.managers,
        status: info.status,
        checkedAt: new Date(),
      },
    });
}

/**
 * The company behind an ЕИК, or null when the register has no such company. Throws in Bulgarian when the
 * number is wrong or neither source answers.
 */
export async function lookupCompany(
  value: string,
  options: { fresh?: boolean } = {},
): Promise<CompanyInfo | null> {
  const eik = normalizeEik(value);
  if (!isValidEik(eik))
    throw new Error("Този ЕИК не е валиден. Провери цифрите.");
  if (!options.fresh) {
    const [cached] = await getDatabase()
      .select()
      .from(registryCompanies)
      .where(eq(registryCompanies.eik, eik))
      .limit(1);
    if (cached?.name && Date.now() - cached.checkedAt.getTime() < FRESH_MS) {
      return {
        eik,
        name: cached.name,
        legalForm: cached.legalForm,
        seat: cached.seat,
        managers: cached.managers,
        status: cached.status,
        source: "registry",
      };
    }
  }
  let limited = false;
  try {
    const info = await fromPortal(eik);
    if (info) await remember(info);
    return info;
  } catch (cause) {
    // The portal allows only a few requests in a short time and answers 429 above that.
    limited = String(cause).includes("HTTP 429");
    console.error("[registry-portal]", eik, cause);
  }
  // VIES knows only VAT-registered companies, so its "no" does not mean the company does not exist.
  try {
    const info = await fromVies(eik);
    if (info) return info;
  } catch (cause) {
    console.error("[registry-vies]", eik, cause);
  }
  throw new Error(
    limited
      ? "Търговският регистър приема само няколко справки за кратко време. Опитай пак след половин минута."
      : "Търговският регистър не отговаря в момента. Опитай след малко или попълни ръчно.",
  );
}
