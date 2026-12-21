import type { CaseKind } from "@/db/schema";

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
