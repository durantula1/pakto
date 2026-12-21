import type {
  CaseKind,
  ProceedingInstance,
  ProceedingStatus,
} from "@/db/schema";

export const caseKindLabels: Record<CaseKind, string> = {
  civil: "Гражданско",
  commercial: "Търговско",
  administrative: "Административно",
  admin_penal: "АНД – админ.-наказателно",
  criminal: "Наказателно",
  enforcement: "Изпълнително",
  advice: "Консултация",
  other: "Друго",
};

/** The name of a case kind; a firm's own kind shows the name the lawyer wrote. */
export function caseKindLabel(kind: CaseKind, customKind?: string | null) {
  return kind === "other" && customKind ? customKind : caseKindLabels[kind];
}

export const instanceLabels: Record<ProceedingInstance, string> = {
  pretrial: "Досъдебно производство",
  first: "Първа инстанция",
  appeal: "Въззивна инстанция",
  cassation: "Касационна инстанция",
  enforcement: "Изпълнително производство",
  other: "Друго производство",
};

export const instanceShort: Record<ProceedingInstance, string> = {
  pretrial: "Досъдебно",
  first: "I инст.",
  appeal: "II инст.",
  cassation: "III инст.",
  enforcement: "Изпълнение",
  other: "Друго",
};

export const proceedingStatusLabels: Record<ProceedingStatus, string> = {
  pending: "Висящо",
  suspended: "Спряно",
  decided: "Решено",
  closed: "Прекратено",
};

/** What the other case is to this one, as the "Свързани дела" list and form say it. */
export type CaseLinkRole =
  "lower" | "higher" | "main" | "private_appeal" | "other";

export const caseLinkRoleLabels: Record<CaseLinkRole, string> = {
  lower: "По-долна инстанция",
  higher: "По-горна инстанция",
  main: "Основно дело",
  private_appeal: "Частна жалба",
  other: "Свързано дело",
};
