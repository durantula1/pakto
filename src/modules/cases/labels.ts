import type { CaseKind, ProceedingInstance, ProceedingStatus } from "@/db/schema";

export const caseKindLabels: Record<CaseKind, string> = {
  civil: "Гражданско",
  commercial: "Търговско",
  administrative: "Административно",
  criminal: "Наказателно",
  enforcement: "Изпълнително",
  advice: "Консултация",
};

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
  closed: "Приключено",
};
