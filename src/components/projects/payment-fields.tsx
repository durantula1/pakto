"use client";

import { useState } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { currencySymbol } from "@/lib/money";

const money = (cents: number, currency: string) =>
  `${new Intl.NumberFormat("bg-BG", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }).format(cents / 100)} ${currencySymbol(currency)}`;

const NONE = "none";

export type PayableInstallment = {
  id: string;
  title: string;
  kind: string;
  offerLabel: string | null;
  /** What this installment still owes. */
  remainingCents: number;
};

/**
 * Which installment the money is for, its kind and the amount. The next unpaid installment is already
 * chosen, so the usual payment is one click; changing the installment brings its own kind and amount.
 *
 * More than what is still owed is allowed (an advance for work not yet agreed, say), but only with an
 * explicit tick: the server refuses it otherwise, since the client gets a receipt by email and
 * 99 999 instead of 999 is a typo.
 */
export function PaymentFields({
  kinds,
  installments,
  remaining,
}: {
  kinds: { value: string; label: string }[];
  /** Unpaid ones, the next due first. */
  installments: PayableInstallment[];
  /** What the agreed offers still owe; absent while nothing is agreed. */
  remaining?: { cents: number; currency: string };
}) {
  const next = installments[0];
  const [installmentId, setInstallmentId] = useState(next?.id ?? NONE);
  const [kind, setKind] = useState(next?.kind ?? "deposit");
  const [value, setValue] = useState(
    next ? (next.remainingCents / 100).toFixed(2) : "",
  );
  const cents = Math.round(Number(value) * 100);
  const over =
    remaining && value && cents > 0 ? cents - Math.max(remaining.cents, 0) : 0;

  function pick(id: string) {
    setInstallmentId(id);
    const picked = installments.find((item) => item.id === id);
    if (!picked) return;
    setKind(picked.kind);
    setValue((picked.remainingCents / 100).toFixed(2));
  }

  return (
    <>
      {installments.length ? (
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="receipt-installment">За вноска</FieldLabel>
          <FormSelect
            id="receipt-installment"
            name="installmentId"
            aria-label="За вноска"
            value={installmentId}
            onChange={pick}
            options={[
              ...installments.map((item) => ({
                value: item.id,
                label: [
                  item.title,
                  item.offerLabel,
                  money(item.remainingCents, remaining?.currency ?? "EUR"),
                ]
                  .filter(Boolean)
                  .join(" · "),
              })),
              { value: NONE, label: "Без конкретна вноска" },
            ]}
          />
        </Field>
      ) : null}
      <Field>
        <FieldLabel htmlFor="receipt-kind">Вид</FieldLabel>
        <FormSelect
          id="receipt-kind"
          name="kind"
          aria-label="Вид"
          value={kind}
          onChange={setKind}
          options={kinds}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="receipt-amount">Получена сума</FieldLabel>
        <Input
          id="receipt-amount"
          type="number"
          name="amount"
          min="0.01"
          step="0.01"
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-describedby="receipt-amount-hint"
        />
        {remaining ? (
          <p
            id="receipt-amount-hint"
            role={over > 0 ? "alert" : undefined}
            className={
              over > 0
                ? "text-xs font-medium text-late"
                : "text-xs text-muted-foreground"
            }
          >
            {over > 0
              ? remaining.cents <= 0
                ? "Проектът вече е изплатен. Цялата сума ще се отчете като надплатена."
                : `С ${money(over, remaining.currency)} над остатъка. Разликата ще се отчете като надплатена.`
              : remaining.cents > 0
                ? `Остават общо ${money(remaining.cents, remaining.currency)}`
                : "Проектът е изплатен изцяло."}
          </p>
        ) : null}
        {over > 0 ? (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="allowOverpay"
              value="1"
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>Да, сумата е повече от остатъка</span>
          </label>
        ) : null}
      </Field>
    </>
  );
}
