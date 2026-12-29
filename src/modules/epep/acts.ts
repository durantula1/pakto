import type { CaseKind, ProceedingInstance } from "@/db/schema";

/** Acts a deadline may run from. Minutes, reasons and separate opinions carry none of their own. */
export function canCarryDeadline(kind: string | null | undefined) {
  const name = (kind ?? "").toLowerCase();
  if (/протокол|мотив|особено мнение/.test(name)) return false;
  return /решение|определение|присъда|разпореждане/.test(name);
}

/**
 * The deadline that usually follows an act (an id from `deadlineTemplates`), or null when the lawyer has to
 * choose. A suggestion only: nothing is saved before the lawyer confirms it.
 */
export function suggestDeadline(
  kind: string | null,
  caseKind: CaseKind,
  instance: ProceedingInstance,
): string | null {
  const name = (kind ?? "").toLowerCase();
  const ruling = /определение|разпореждане/.test(name);
  const judgment = name.includes("решение");
  switch (caseKind) {
    case "civil":
    case "commercial":
      if (ruling) return "private";
      if (!judgment) return null;
      return instance === "first"
        ? "appeal"
        : instance === "appeal"
          ? "cassation"
          : null;
    case "administrative":
      // Judgments of the administrative courts and, in АНД cases, of the district ones go straight to cassation.
      return judgment && instance === "first" ? "apk-cassation" : null;
    case "admin_penal":
      return judgment && instance === "first" ? "apk-cassation" : null;
    case "criminal":
      if (name.includes("присъда"))
        return instance === "first" ? "npk-appeal" : "npk-cassation";
      if (ruling) return "npk-private";
      return judgment && instance === "appeal" ? "npk-cassation" : null;
    default:
      return null;
  }
}

/** "Решение № 412". */
export const actName = (act: { kind: string | null; number: string | null }) =>
  [act.kind ?? "Акт", act.number ? `№ ${act.number}` : null]
    .filter(Boolean)
    .join(" ");

/** The calendar title of a deadline for an act: "Въззивна жалба срещу решение № 412". */
export function actDeadlineTitle(
  template: string,
  act: { kind: string | null; number: string | null },
) {
  const number = act.number ? ` № ${act.number}` : "";
  return (
    template.includes(" срещу ")
      ? `${template}${number}`
      : `${template} · ${actName(act)}`
  ).slice(0, 200);
}
