"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { confirmFeesAction } from "@/modules/cases/fee-actions";

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
});

type PortalFee = {
  id: string;
  title: string;
  amountMinor: number;
  receivedMinor: number;
  /** ISO date the fee is due on, when one is agreed. */
  dueOn: string | null;
  paid: boolean;
  confirmed: boolean;
};

/**
 * The client's whole fee for the case, as a short list: what each fee is for, how much, and whether
 * it is paid. The fees the firm asked about get one "Потвърждавам" for all of them.
 */
export function FeeConfirmation({
  projectPublicId,
  fees,
}: {
  projectPublicId: string;
  fees: PortalFee[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (!fees.length) return null;
  const open = done ? [] : fees.filter((fee) => !fee.confirmed);
  const total = fees.reduce((sum, fee) => sum + fee.amountMinor, 0);
  const label = open.length ? "Хонорар за потвърждение" : "Хонорар";
  return (
    <section
      aria-label={label}
      className="grid gap-4 border border-ink bg-card p-5"
    >
      <span className="font-mono text-2xs tracking-[0.06em] text-blue uppercase">
        {label}
      </span>
      <ul className="border-t">
        {fees.map((fee) => (
          <li
            key={fee.id}
            className="flex items-baseline justify-between gap-4 border-b py-2.5"
          >
            <span className="min-w-0">
              {fee.title}
              {fee.paid ? (
                <span className="ml-2 text-xs font-medium text-ok">Платен</span>
              ) : fee.dueOn || fee.receivedMinor > 0 ? (
                <span className="block text-xs text-muted-foreground">
                  {[
                    fee.receivedMinor > 0
                      ? `платени ${euro.format(fee.receivedMinor / 100)}`
                      : null,
                    fee.dueOn
                      ? `срок ${fee.dueOn.split("-").reverse().join(".")}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
            </span>
            <span className="font-medium tabular-nums">
              {euro.format(fee.amountMinor / 100)}
            </span>
          </li>
        ))}
        {fees.length > 1 ? (
          <li className="flex items-baseline justify-between gap-4 py-2.5 font-semibold">
            <span>Общо</span>
            <span className="tabular-nums">{euro.format(total / 100)}</span>
          </li>
        ) : null}
      </ul>
      {done ? (
        <p className="inline-flex items-center gap-2 font-medium text-ok">
          <Check className="size-4" /> Благодарим. Потвърждението е изпратено.
        </p>
      ) : open.length ? (
        <div className="grid gap-2">
          <Button
            className="h-12 text-base"
            isDisabled={pending}
            onPress={() =>
              start(async () => {
                const result = await confirmFeesAction({ projectPublicId });
                if (result?.error) setError(result.error);
                else setDone(true);
              })
            }
          >
            {pending ? "Изпращане…" : "Потвърждавам хонорара"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Потвърждението се записва с дата и час. Ако нещо не е както сте се
            разбрали, обадете се на адвоката си преди да потвърдите.
          </p>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Check className="size-4 text-ok" /> Потвърдихте хонорара.
        </p>
      )}
    </section>
  );
}
