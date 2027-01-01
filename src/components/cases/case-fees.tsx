"use client";

import { Check, Send, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import {
  addFeeAction,
  deleteFeeAction,
  markFeePaidAction,
  requestFeeConfirmationAction,
} from "@/modules/cases/fee-actions";
import { RemindPayment } from "@/components/finance/remind-payment";
import { cn } from "@/lib/utils";

export type CaseFee = {
  id: string;
  title: string;
  amountMinor: number;
  receivedMinor: number;
  requested: boolean;
  confirmedOn: string | null;
  remindedOn: string | null;
};

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  // "5 950,00 €" as everywhere else; Bulgarian leaves the space out below 10 000 by default.
  useGrouping: "always",
});
const money = (minor: number) => euro.format(minor / 100);

/**
 * A law firm's fees in a case: type what it is for and how much, press "Добави". Each fee can be
 * marked paid in one click, and the open ones go to the client for confirmation in one more.
 */
export function CaseFees({
  projectId,
  fees,
  canManage,
  portal,
}: {
  projectId: string;
  fees: CaseFee[];
  canManage: boolean;
  portal: boolean;
}) {
  const total = fees.reduce((sum, fee) => sum + fee.amountMinor, 0);
  const paid = fees.reduce(
    (sum, fee) => sum + Math.min(fee.receivedMinor, fee.amountMinor),
    0,
  );
  const unconfirmed = fees.filter((fee) => !fee.confirmedOn);
  const waiting =
    unconfirmed.length > 0 && unconfirmed.every((fee) => fee.requested);

  return (
    <section className="flex flex-col gap-5">
      {fees.length ? (
        <div className="grid border border-ink bg-card sm:grid-cols-3">
          {[
            ["Хонорар", money(total)],
            ["Платено", money(paid)],
            ["Остава", money(Math.max(total - paid, 0))],
          ].map(([label, value]) => (
            <div
              key={label}
              className="border-b border-ink p-4 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
            >
              <p className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                {label}
              </p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {canManage ? (
        <ActionForm
          action={addFeeAction}
          success="Хонорарът е добавен"
          className="grid gap-2"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              name="title"
              required
              minLength={2}
              maxLength={180}
              aria-label="За какво е хонорарът"
              placeholder="За какво, напр. Процесуално представителство, I инстанция"
              className="h-11 flex-1"
            />
            <div className="relative sm:w-40">
              <Input
                name="amount"
                required
                inputMode="decimal"
                aria-label="Сума в евро"
                placeholder="Сума"
                className="h-11 pr-8 tabular-nums"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
            <ActionSubmit className="h-11 px-5">Добави</ActionSubmit>
          </div>
        </ActionForm>
      ) : null}

      {fees.length ? (
        <ul className="border-t border-ink">
          {fees.map((fee) => {
            const done = fee.receivedMinor >= fee.amountMinor;
            const partial = !done && fee.receivedMinor > 0;
            return (
              <li
                key={fee.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{fee.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {fee.confirmedOn ? (
                      <span className="text-ok">
                        Потвърден от клиента · {fee.confirmedOn}
                      </span>
                    ) : fee.requested ? (
                      "Чака потвърждение от клиента"
                    ) : (
                      "Не е изпратен на клиента"
                    )}
                    {partial ? ` · платени ${money(fee.receivedMinor)}` : null}
                  </p>
                </div>
                <span className="text-lg font-semibold tabular-nums">
                  {money(fee.amountMinor)}
                </span>
                {!done &&
                canManage &&
                portal &&
                (fee.requested || fee.confirmedOn) ? (
                  <RemindPayment
                    projectId={projectId}
                    installmentId={fee.id}
                    remindedOn={fee.remindedOn}
                    label="Напомни за плащане"
                  />
                ) : null}
                {done ? (
                  <span className="inline-flex h-9 items-center gap-1.5 bg-ok px-3 text-sm font-medium text-white">
                    <Check className="size-4" /> Платен
                  </span>
                ) : canManage ? (
                  <ActionForm
                    action={markFeePaidAction}
                    success="Записано като платено"
                  >
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="installmentId" value={fee.id} />
                    <ActionSubmit variant="outline" className="h-9">
                      Платен
                    </ActionSubmit>
                  </ActionForm>
                ) : null}
                {canManage && !fee.confirmedOn && fee.receivedMinor === 0 ? (
                  <ConfirmDialog
                    trigger={
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`Изтрий „${fee.title}“`}
                        className="size-9 text-muted-foreground"
                      >
                        <X className="size-4" />
                      </Button>
                    }
                    title="Да изтрия ли хонорара?"
                    description={`„${fee.title}“ ще изчезне от хонорарите по делото.`}
                    confirmLabel="Изтрий"
                    action={deleteFeeAction}
                    fields={{ projectId, installmentId: fee.id }}
                    success="Хонорарът е изтрит"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Още няма хонорар. Напиши за какво е и сумата, после натисни „Добави“.
        </p>
      )}

      {canManage && portal && unconfirmed.length ? (
        <ActionForm
          action={requestFeeConfirmationAction}
          success="Изпратено на клиента"
          className={cn(
            "flex flex-wrap items-center gap-3 border border-ink p-4",
            waiting ? "bg-card" : "bg-blue-tint",
          )}
        >
          <input type="hidden" name="projectId" value={projectId} />
          <p className="min-w-0 flex-1 text-sm">
            {waiting
              ? "Клиентът е получил хонорара по имейл и още не го е потвърдил."
              : unconfirmed.length === 1
                ? "Клиентът получава имейл и потвърждава хонорара от личния си линк."
                : `Клиентът получава имейл с ${unconfirmed.length} хонорара и ги потвърждава от личния си линк.`}
          </p>
          <ActionSubmit
            variant={waiting ? "outline" : "default"}
            className="h-10 gap-2"
          >
            <Send className="size-4" />{" "}
            {waiting ? "Напомни" : "Изпрати за потвърждение"}
          </ActionSubmit>
        </ActionForm>
      ) : null}
    </section>
  );
}
