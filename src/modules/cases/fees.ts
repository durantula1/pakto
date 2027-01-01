/** What a law firm's fee looks like to the eye: shared by „Хонорари“, the case and the Excel file. */

export type FeeStatus = "paid" | "late" | "partial" | "unpaid";

type FeeMoney = {
  amountMinor: number;
  receivedMinor: number;
  /** ISO date, or null when nobody agreed one: such a fee is never overdue. */
  dueOn: string | null;
};

export const feeStatusLabels: Record<FeeStatus, string> = {
  paid: "Платен",
  late: "Просрочен",
  partial: "Частично платен",
  unpaid: "Неплатен",
};

export const feeRest = (fee: FeeMoney) =>
  Math.max(fee.amountMinor - fee.receivedMinor, 0);

/** An overdue fee stays red even when a part of it is paid. */
export function feeStatus(fee: FeeMoney, today: string): FeeStatus {
  if (!feeRest(fee)) return "paid";
  if (fee.dueOn && fee.dueOn < today) return "late";
  return fee.receivedMinor > 0 ? "partial" : "unpaid";
}

export const feeStatusOptions = [
  { value: "all", label: "Всички" },
  { value: "open", label: "Има остатък" },
  { value: "late", label: "Просрочени" },
  { value: "partial", label: "Частично платени" },
  { value: "unpaid", label: "Неплатени" },
  { value: "paid", label: "Платени" },
];

/** „Частично платени“ and „Неплатени“ also find the overdue ones: the filter asks what came in, not when. */
export function feeMatchesStatus(fee: FeeMoney, status: string, today: string) {
  switch (status) {
    case "open":
      return feeRest(fee) > 0;
    case "late":
    case "paid":
      return feeStatus(fee, today) === status;
    case "partial":
      return feeRest(fee) > 0 && fee.receivedMinor > 0;
    case "unpaid":
      return fee.receivedMinor <= 0;
    default:
      return true;
  }
}
