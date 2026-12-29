import type { CaseCostKind } from "@/db/schema";

/** What a cost can be, in the words of the list under чл. 80 ГПК. Read by the server and the browser. */
export const costKinds: Record<CaseCostKind, string> = {
  fee: "Адвокатско възнаграждение",
  state_fee: "Държавна такса",
  expert: "Депозит за вещо лице",
  other: "Друго",
};

export const COSTS_FOLDER = "Разноски";

export type CaseCost = {
  id: string;
  kind: CaseCostKind;
  title: string;
  amountCents: number;
  paidOn: string | null;
  documentId: string | null;
  documentName: string | null;
};
