export type ClientKind = "person" | "company";

export const clientKindLabels: Record<ClientKind, string> = {
  person: "Физическо лице",
  company: "Юридическо лице",
};

/** Words that only the name of a legal entity has. */
const companyWords = new Set([
  "ЕООД",
  "ООД",
  "ЕАД",
  "АД",
  "СД",
  "КД",
  "КДА",
  "АДСИЦ",
  "ДЗЗД",
  "EOOD",
  "OOD",
  "EAD",
  "LTD",
  "LLC",
  "GMBH",
  "СДРУЖЕНИЕ",
  "ФОНДАЦИЯ",
  "КООПЕРАЦИЯ",
  "ОБЩИНА",
  "МИНИСТЕРСТВО",
]);

/**
 * Person or legal entity: what the firm chose, otherwise by the name and the ЕИК. A sole trader (ЕТ) has an
 * ЕИК and is still a person.
 */
export function clientKind(client: {
  kind?: string | null;
  name: string;
  eik?: string | null;
}): ClientKind {
  if (client.kind === "person" || client.kind === "company") return client.kind;
  const words = client.name.toUpperCase().split(/[^\p{L}\p{N}]+/u);
  if (words.includes("ЕТ")) return "person";
  return client.eik || words.some((word) => companyWords.has(word))
    ? "company"
    : "person";
}
