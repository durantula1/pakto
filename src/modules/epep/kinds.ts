import type { CaseKind, ProceedingInstance } from "@/db/schema";

/** Pakto's case kind for the name of a case kind in ЕПЕП ("Частно гражданско дело" is civil). */
export function caseKindFor(epepKindName: string): CaseKind {
  const name = epepKindName.toLowerCase();
  if (name.includes("административ") && name.includes("наказ"))
    return "admin_penal";
  if (name.includes("наказ")) return "criminal";
  if (name.includes("административ")) return "administrative";
  if (name.includes("търгов") || name.includes("несъстоятел"))
    return "commercial";
  if (name.includes("изпълнит")) return "enforcement";
  return "civil";
}

/** The instance a case in ЕПЕП belongs to, from its kind ("Въззивно гражданско дело") and its court. */
export function instanceFor(
  epepKindName: string,
  courtName: string,
): ProceedingInstance {
  const kind = epepKindName.toLowerCase();
  const court = courtName.toLowerCase();
  if (kind.includes("касацион") || court.includes("върхов")) return "cassation";
  if (kind.includes("въззив") || court.includes("апелатив")) return "appeal";
  return "first";
}
