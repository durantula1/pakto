import type { EpepOption } from "@/modules/epep/client";

/**
 * Reads a pasted list of cases the way lawyers write them: "гр.д. 1482/2026, РС Пловдив, Иван Петров". Pure
 * functions, used in the browser while typing and on the server to recognise what is already in Pakto.
 */

const words = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** What the short forms stand for, as the words of the court's full name. */
const shortCourts: Record<string, string[]> = {
  рс: ["районен"],
  ос: ["окръжен"],
  ас: ["апелативен"],
  апс: ["апелативен"],
  адмс: ["административен"],
  адм: ["административен"],
  срс: ["софия", "районен"],
  сгс: ["софия", "градски"],
  сос: ["софия", "окръжен"],
  сас: ["софия", "апелативен"],
  ассг: ["административен", "софия", "град"],
  ассо: ["административен", "софия", "област"],
  вкс: ["върховен", "касационен"],
  вас: ["върховен", "административен"],
};
/** Words of a court's name that never belong to a client. */
const courtWord =
  /^(съд|съда|гр|град|на|при|районен|окръжен|апелативен|административен|градски|върховен|касационен)$/;

const courtKey = (name: string) =>
  words(name)
    .filter((word) => word !== "съд")
    .map((word) => (word.startsWith("софийск") ? "софия" : word));

/** "Хасково" alone: a city with several courts, so the lawyer picks one, but it is not the client's name. */
function namesCity(text: string, courts: EpepOption[]) {
  const city = words(text).join(" ");
  return (
    city.length > 2 &&
    courts.some((court) => words(court.name).join(" ").endsWith(`съд ${city}`))
  );
}

/** Names whose adjective is not the city plus "ски". */
const cityAdjectives: Record<string, string> = {
  врачански: "враца",
  старозагорски: "стара загора",
  новозагорски: "нова загора",
  великотърновски: "велико търново",
  малкотърновски: "малко търново",
  горнооряховски: "горна оряховица",
  гоцеделчевски: "гоце делчев",
  белослатински: "бяла слатина",
  червенобрежки: "червен бряг",
};

/** "Варненски" before "районен съд" is Варна: the city that shares the longest beginning with it. */
function cityOfAdjective(word: string, courts: EpepOption[]) {
  if (cityAdjectives[word]) return cityAdjectives[word];
  if (!/(?:ски|шки|чки|щки)$/.test(word)) return null;
  let best = "";
  let size = 0;
  for (const court of courts) {
    const city = words(court.name.split(" - ")[1] ?? "").join(" ");
    let same = 0;
    while (same < city.length && city[same] === word[same]) same++;
    if (
      same >= Math.max(3, city.length - (city.length > 6 ? 2 : 1)) &&
      same > size
    ) {
      best = city;
      size = same;
    }
  }
  return best || null;
}

/** The court a text names, when exactly one fits; with the words of the text it used. */
export function matchCourt(text: string, courts: EpepOption[], hint = "") {
  const source = words(text);
  // "АС Бургас" is the Court of Appeal, unless the number is of an administrative case ("адм.д.", "к.а.н.д.").
  // Only the administrative courts of Sofia are "София-град" and "София-област".
  const administrative =
    /адм|а\.?н|анд/i.test(hint) || /софия\s*-?\s*(град|област)/i.test(text);
  const expand = (word: string) =>
    shortCourts[word === "ас" && administrative ? "адмс" : word] ?? [];
  const known = new Map<string, string>();
  source.forEach((word, index) => {
    if (word.startsWith("софийск")) known.set("софия", word);
    else if (word === "в" && source[index + 1]?.startsWith("търнов"))
      known.set("велико", word);
    else if (word === "ст" && source[index + 1]?.startsWith("загор"))
      known.set("стара", word);
    else {
      known.set(word, word);
      for (const full of expand(word)) known.set(full, word);
      if (
        /^(районен|окръжен|апелативен|административен)$/.test(
          source[index + 1] ?? "",
        )
      )
        for (const part of words(cityOfAdjective(word, courts) ?? ""))
          known.set(part, word);
    }
  });
  let best: { court: EpepOption; size: number } | null = null;
  let tie = false;
  for (const court of courts) {
    const key = courtKey(court.name);
    if (!key.length || !key.every((word) => known.has(word))) continue;
    if (!best || key.length > best.size) {
      best = { court, size: key.length };
      tie = false;
    } else if (key.length === best.size) tie = true;
  }
  if (!best || tie) return null;
  return {
    court: best.court,
    used: new Set(courtKey(best.court.name).map((word) => known.get(word)!)),
  };
}

/** "1482/2026", "1482 / 2026 г." or "1482/26". */
export function caseNumberIn(text: string) {
  const match = /(\d{1,7})\s*\/\s*((?:19|20)\d{2}|\d{2})(?!\d)/.exec(text);
  if (!match) return null;
  const year = Number(match[2]);
  return {
    number: Number(match[1]),
    year: year < 100 ? 2000 + year : year,
    text: match[0],
  };
}

const kindPattern =
  /(?<!\p{L})((?:в|вз|к|ч|въззивно|касационно|частно)\.?\s*){0,3}(гр|гражданско|т|търг|търговско|адм|административно|нохд|нчхд|нахд|анд|а\.?н|н\.?о\.?х|н\.?ч\.?х|наказателно)\.?\s*(?:д(?:ело)?\.?)?(?:\s*№)?\s*(?=\d)/iu;

/** "гр. д." before the number: a hint for choosing between cases with the same number. */
export function kindHintIn(text: string) {
  return kindPattern.exec(text)?.[0].trim() ?? "";
}

/** Whether a kind from ЕПЕП ("Частно гражданско дело") is what the hint ("ч.гр.д.") says. */
export function kindFits(hint: string, kindName: string) {
  const value = hint.toLowerCase().replace(/[\s№]/g, "");
  if (!value) return true;
  const name = kindName.toLowerCase();
  const admin = name.includes("административ");
  const penal = name.includes("наказ");
  if (/нчх/.test(value.replace(/\./g, "")))
    return penal && name.includes("частен");
  if (/нох/.test(value.replace(/\./g, "")))
    return penal && name.includes("общ");
  if (/^а\.?н|анд|нахд/.test(value)) return admin && penal;
  if (value.includes("наказ")) return penal && !admin;
  if (value.includes("адм")) return admin && !penal;
  if (value.includes("гр")) {
    if (!name.includes("граждан")) return false;
  } else if (/(^|[.чвк])т/.test(value) && !name.includes("търгов"))
    return false;
  // "ч." and "в." narrow the choice only when they are written.
  const isPrivate = /(^|[вк.])ч/.test(value) || value.includes("частно");
  return isPrivate === name.includes("частно");
}

export type ListRow = {
  client: string;
  email: string;
  caseNumber: string;
  number: number | null;
  year: number | null;
  courtId: number | null;
  courtText: string;
  hint: string;
};

/** One line of the pasted list. Whatever is not a number, a court or an email is the client. */
export function parseLine(line: string, courts: EpepOption[]): ListRow {
  const email = /[^\s,;|<>]+@[^\s,;|<>]+\.[^\s,;|<>]+/.exec(line)?.[0] ?? "";
  let rest = email ? line.replace(email, " ") : line;
  const found = caseNumberIn(rest);
  const hint = kindHintIn(rest);
  const caseNumber = found
    ? `${hint ? `${hint} ` : ""}${found.number}/${found.year}`
    : "";
  if (hint) rest = rest.replace(hint, " ");
  if (found)
    rest = rest.replace(found.text, " ").replace(/№|\sг\.(?=\s|,|;|$)/g, " ");
  const court = matchCourt(rest, courts, hint);
  const parts = rest
    .split(/[\t;,|]+/)
    .map((part) => {
      // The court's words go only from the part that names it, so "Пловдив Билд ООД" stays whole.
      const own = court
        ? words(part).filter((word) => court.used.has(word)).length ===
          court.used.size
        : words(part).some(
            (word) => shortCourts[word] || courtWord.test(word),
          ) || namesCity(part, courts);
      if (!own) return { client: part, court: "" };
      if (!court) return { client: "", court: part };
      const kept = part
        .split(/\s+/)
        .filter((token) => {
          const token_ = words(token);
          return (
            token_.length > 0 &&
            !token_.every(
              (word) => court.used.has(word) || courtWord.test(word),
            )
          );
        })
        .join(" ");
      return { client: kept, court: part };
    })
    .map((part) => ({
      client: part.client.replace(/^[\s.\-–:]+|[\s\-–:]+$/g, ""),
      court: part.court.trim(),
    }));
  return {
    client: parts
      .map((part) => part.client)
      .filter(Boolean)
      .join(", ")
      .replace(/^(?:консултация|съвет|договор)\s+(?=\S)/iu, "")
      .slice(0, 200),
    email: email.toLowerCase(),
    caseNumber,
    number: found?.number ?? null,
    year: found?.year ?? null,
    courtId: court?.court.id ?? null,
    courtText: parts
      .map((part) => part.court)
      .filter(Boolean)
      .join(", ")
      .slice(0, 120),
    hint,
  };
}

export const parseList = (text: string, courts: EpepOption[]) =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d{1,3}[.)]\s+|[-•*]\s*)/, "").trim())
    .filter((line) => /\p{L}|\d/u.test(line))
    .map((line) => parseLine(line, courts));
