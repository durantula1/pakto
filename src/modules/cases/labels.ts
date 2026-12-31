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

/** Kinds offered for a matter outside court. Kept as `other` + the name, like a firm's own kind. */
export const outsideCourtKinds = [
  "Пред институция",
  "Нотариално",
  "Преговори",
  "Договор",
  "Представителство",
];

/**
 * A matter outside court (an institution, a notary, negotiations): only "Извън съда" proceedings,
 * or none at all on a consultation or a kind without a court. A court proceeding makes it a case.
 */
export function isOutsideCourt(
  caseKind: CaseKind,
  proceedings: { instance: ProceedingInstance; linked: boolean }[],
) {
  if (!proceedings.length) return caseKind === "other" || caseKind === "advice";
  return proceedings.every((item) => item.instance === "other" && !item.linked);
}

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
  other: "Извън съда",
};

export const instanceShort: Record<ProceedingInstance, string> = {
  pretrial: "Досъдебно",
  first: "I инст.",
  appeal: "II инст.",
  cassation: "III инст.",
  enforcement: "Изпълнение",
  other: "Извън съда",
};

export const proceedingStatusLabels: Record<ProceedingStatus, string> = {
  pending: "Висящо",
  suspended: "Спряно",
  decided: "Решено",
  closed: "Прекратено",
};

/** Outside court nothing is pending or decided: the same states in other words. */
const outsideStatusLabels: Record<ProceedingStatus, string> = {
  pending: "В работа",
  suspended: "Спряно",
  decided: "Приключено",
  closed: "Прекратено",
};

export function proceedingStatusLabel(
  status: ProceedingStatus,
  instance: ProceedingInstance,
) {
  return (instance === "other" ? outsideStatusLabels : proceedingStatusLabels)[
    status
  ];
}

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
