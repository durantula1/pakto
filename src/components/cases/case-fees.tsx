"use client";

import { useState } from "react";
import { CalendarPlus, Check, Pencil, Send, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { FeeStatusBadge } from "@/components/cases/fee-status-badge";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import {
  addFeeAction,
  cancelFeePaymentAction,
  deleteFeeAction,
  markFeePaidAction,
  recordFeePartAction,
  requestFeeConfirmationAction,
  setFeeDueDateAction,
} from "@/modules/cases/fee-actions";
import { feeRest, feeStatus } from "@/modules/cases/fees";
import { RemindPayment } from "@/components/finance/remind-payment";
import { cn } from "@/lib/utils";

export type CaseFee = {
  id: string;
  title: string;
  amountMinor: number;
  receivedMinor: number;
  /** ISO date, or null when nobody agreed one. */
  dueOn: string | null;
  requested: boolean;
  confirmedOn: string | null;
  remindedOn: string | null;
  payments: { id: string; amountMinor: number; receivedOn: string }[];
};

const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  // "5 950,00 €" as everywhere else; Bulgarian leaves the space out below 10 000 by default.
  useGrouping: "always",
});
const money = (minor: number) => euro.format(minor / 100);
const day = (value: string) => value.split("-").reverse().join(".");

/**
 * A law firm's fees in a case: type what it is for and how much, press "Добави". Each fee can be
 * marked paid in one click (or partly paid, with a sum), may have a due date, and the open ones go to the client for confirmation in one more.
 */
export function CaseFees({
  projectId,
  fees,
  today,
  canManage,
  portal,
}: {
  projectId: string;
  fees: CaseFee[];
  today: string;
  canManage: boolean;
  portal: boolean;
}) {
  const [added, setAdded] = useState(0);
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
          onSuccess={() => setAdded((count) => count + 1)}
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
            <div className="flex items-center gap-2 sm:w-52">
              <span className="shrink-0 text-sm text-muted-foreground">
                Падеж
              </span>
              {/* A date field keeps its value when the form resets: a new one, or the next fee gets this date. */}
              <DatePicker
                key={added}
                name="dueOn"
                aria-label="Падеж, по желание"
                className="h-11"
              />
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
            const status = feeStatus(fee, today);
            return (
              <li
                key={fee.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3"
              >
                <div className="min-w-60 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                    {fee.title}
                    {status === "late" || status === "partial" ? (
                      <FeeStatusBadge status={status} />
                    ) : null}
                  </p>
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
                  </p>
                  {partial ? (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Платени {money(fee.receivedMinor)} · остават{" "}
                      {money(feeRest(fee))}
                    </p>
                  ) : null}
                  {canManage && fee.payments.length ? (
                    <ul className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {fee.payments.map((payment) => (
                        <li
                          key={payment.id}
                          className="flex items-center gap-1"
                        >
                          {day(payment.receivedOn)} ·{" "}
                          {money(payment.amountMinor)}
                          <ConfirmDialog
                            trigger={
                              <Button
                                type="button"
                                variant="ghost"
                                aria-label={`Отмени плащането от ${money(payment.amountMinor)}, ${day(payment.receivedOn)}`}
                                className="h-7 px-1.5 text-xs font-normal underline underline-offset-2 max-sm:h-9"
                              >
                                Отмени
                              </Button>
                            }
                            title="Да отменя ли плащането?"
                            description={`${money(payment.amountMinor)} от ${day(payment.receivedOn)} по „${fee.title}“ вече няма да се брои. Клиентът получава имейл за това. После можеш да запишеш вярното плащане.`}
                            confirmLabel="Отмени плащането"
                            action={cancelFeePaymentAction}
                            fields={{ projectId, receiptId: payment.id }}
                            success="Плащането е отменено"
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {done ? null : (
                    <DueDate
                      projectId={projectId}
                      fee={fee}
                      late={status === "late"}
                      canManage={canManage}
                    />
                  )}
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
                  <PartPayment projectId={projectId} fee={fee} today={today} />
                ) : null}
                {!done && canManage ? (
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

/** When the fee is due: a small line that opens the date. Optional, so it never stands in the way. */
function DueDate({
  projectId,
  fee,
  late,
  canManage,
}: {
  projectId: string;
  fee: CaseFee;
  late: boolean;
  canManage: boolean;
}) {
  const text = fee.dueOn ? `Падеж ${day(fee.dueOn)}` : null;
  const tone = late ? "font-medium text-late-ink" : "text-muted-foreground";
  if (!canManage)
    return text ? (
      <p className={cn("text-xs tabular-nums", tone)}>{text}</p>
    ) : null;
  return (
    <PopoverTrigger>
      <Button
        type="button"
        variant="ghost"
        aria-label={`${text ?? "Добави падеж"}: „${fee.title}“`}
        className={cn(
          "-ml-1 h-7 gap-1.5 px-1 text-xs font-normal tabular-nums max-sm:h-9",
          tone,
        )}
      >
        {text ? (
          <>
            {text} <Pencil className="size-3" />
          </>
        ) : (
          <>
            <CalendarPlus className="size-3.5" /> Добави падеж
          </>
        )}
      </Button>
      <Popover placement="bottom start" className="p-4">
        <ActionForm
          action={setFeeDueDateAction}
          success="Падежът е записан"
          className="grid gap-3"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="installmentId" value={fee.id} />
          <Field>
            <FieldLabel htmlFor={`fee-due-${fee.id}`}>Падеж</FieldLabel>
            <DatePicker
              id={`fee-due-${fee.id}`}
              name="dueOn"
              required
              aria-label="Падеж"
              defaultValue={fee.dueOn ?? ""}
              className="h-10"
            />
          </Field>
          <ActionSubmit className="h-10">Запази</ActionSubmit>
        </ActionForm>
        {fee.dueOn ? (
          <ActionForm
            action={setFeeDueDateAction}
            success="Падежът е махнат"
            className="grid"
          >
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="installmentId" value={fee.id} />
            <input type="hidden" name="dueOn" value="" />
            <ActionSubmit variant="outline" className="h-10">
              Махни падежа
            </ActionSubmit>
          </ActionForm>
        ) : null}
      </Popover>
    </PopoverTrigger>
  );
}

function PartPayment({
  projectId,
  fee,
  today,
}: {
  projectId: string;
  fee: CaseFee;
  today: string;
}) {
  return (
    <PopoverTrigger>
      <Button type="button" variant="outline" className="h-9">
        Частично плащане
      </Button>
      <Popover placement="bottom end" className="p-4">
        <ActionForm
          action={recordFeePartAction}
          success="Плащането е записано"
          className="grid gap-3"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="installmentId" value={fee.id} />
          <Field>
            <FieldLabel htmlFor={`fee-part-${fee.id}`}>
              Колко е платено (€)
            </FieldLabel>
            <Input
              id={`fee-part-${fee.id}`}
              name="amount"
              required
              autoFocus
              inputMode="decimal"
              placeholder={`до ${money(feeRest(fee))}`}
              className="h-10 tabular-nums"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`fee-part-day-${fee.id}`}>Дата</FieldLabel>
            <DatePicker
              id={`fee-part-day-${fee.id}`}
              name="receivedOn"
              required
              max="today"
              aria-label="Дата на плащането"
              defaultValue={today}
              className="h-10"
            />
          </Field>
          <ActionSubmit className="h-10">Запиши</ActionSubmit>
        </ActionForm>
      </Popover>
    </PopoverTrigger>
  );
}
