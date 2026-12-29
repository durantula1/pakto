"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Plus, Printer, X } from "lucide-react";

import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import {
  computeInterestWithPayments,
  parseTypedAmount,
  roundCents,
  type LegalRate,
  type PaymentOrder,
} from "@/lib/legal-interest";
import { formatAmount } from "@/lib/money";

const day = (date: string) => date.split("-").reverse().join(".");
const percent = (value: number) =>
  `${value.toLocaleString("bg-BG", { maximumFractionDigits: 3 })} %`;

type Row = { id: number; date: string; amount: string };

/** Legal interest by half-years, with the debtor's partial payments, ready to print for the case. */
export function InterestTool({
  rates,
  today,
}: {
  rates: LegalRate[];
  today: string;
}) {
  const [principalText, setPrincipalText] = useState("");
  const [currency, setCurrency] = useState<"EUR" | "BGN">("EUR");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<Row[]>([]);
  const [order, setOrder] = useState<PaymentOrder>("interest");

  const principal = parseTypedAmount(principalText);
  const symbol = currency === "EUR" ? "€" : "лв.";
  const money = (value: number) => `${formatAmount(value)} ${symbol}`;
  const computed = useMemo(() => {
    if (!principalText || !from || !to) return null;
    if (!(principal > 0))
      return { error: "Въведете сумата като число, напр. 10 000,00." };
    // A payment still being typed does not blank the result.
    const payments = rows
      .map((row) => ({ date: row.date, amount: parseTypedAmount(row.amount) }))
      .filter((row) => row.date && row.amount > 0);
    try {
      return {
        result: computeInterestWithPayments(
          rates,
          principal,
          from,
          to,
          payments,
          order,
        ),
      };
    } catch (cause) {
      return {
        error: cause instanceof Error ? cause.message : "Проверете данните.",
      };
    }
  }, [rates, principal, principalText, from, to, rows, order]);
  const result = computed && "result" in computed ? computed.result : null;
  const latest = rates.at(-1);
  const change = (id: number, next: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...next } : row)),
    );

  return (
    <section
      aria-label="Калкулатор"
      className="grid gap-5 border border-ink bg-card p-5 text-[0.9375rem] sm:p-8 print:!border-0 print:!p-0"
    >
      <div className="grid gap-5 print:hidden">
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <label className="grid gap-1.5 font-medium">
            Главница
            <Input
              inputMode="decimal"
              value={principalText}
              onChange={(event) => setPrincipalText(event.target.value)}
              placeholder="10 000,00"
              className="h-11 font-mono"
            />
          </label>
          <div className="grid gap-1.5 font-medium">
            <span>Валута</span>
            <FormSelect
              aria-label="Валута"
              value={currency}
              onChange={(value) => setCurrency(value as "EUR" | "BGN")}
              className="h-11"
              options={[
                { value: "EUR", label: "€" },
                { value: "BGN", label: "лв." },
              ]}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 font-medium">
            <span>Лихва от</span>
            <DatePicker
              min="2005-01-01"
              value={from}
              onChange={setFrom}
              aria-label="Лихва от"
              className="h-11"
            />
            <span className="text-xs font-normal text-muted-foreground">
              Обикновено денят след падежа.
            </span>
          </div>
          <div className="grid content-start gap-1.5 font-medium">
            <span>До (включително)</span>
            <DatePicker
              value={to}
              onChange={setTo}
              aria-label="До (включително)"
              className="h-11"
            />
          </div>
        </div>
        <div className="grid gap-3">
          <span className="font-medium">Плащания междувременно</span>
          {rows.map((row, index) => (
            <div
              key={row.id}
              className="grid grid-cols-[1fr_2.75rem] items-center gap-2 sm:grid-cols-[1fr_1fr_2.75rem]"
            >
              <DatePicker
                value={row.date}
                onChange={(date) => change(row.id, { date })}
                aria-label={`Дата на плащане ${index + 1}`}
                className="h-11"
              />
              <Input
                inputMode="decimal"
                value={row.amount}
                onChange={(event) =>
                  change(row.id, { amount: event.target.value })
                }
                aria-label={`Сума на плащане ${index + 1}`}
                placeholder="2 000,00"
                className="h-11 font-mono max-sm:order-last"
              />
              <Button
                type="button"
                variant="ghost"
                className="size-11"
                aria-label={`Махнете плащане ${index + 1}`}
                onPress={() =>
                  setRows((current) =>
                    current.filter((item) => item.id !== row.id),
                  )
                }
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-11 justify-self-start"
            isDisabled={rows.length >= 50}
            onPress={() =>
              setRows((current) => [
                ...current,
                { id: (current.at(-1)?.id ?? 0) + 1, date: "", amount: "" },
              ])
            }
          >
            <Plus className="size-4" /> Добавете плащане
          </Button>
          {rows.length ? (
            <div className="grid gap-1.5 font-medium">
              <span>Плащането покрива първо</span>
              <FormSelect
                aria-label="Плащането покрива първо"
                value={order}
                onChange={(value) => setOrder(value as PaymentOrder)}
                className="h-11"
                options={[
                  {
                    value: "interest",
                    label: "Лихвата, после главницата (чл. 76, ал. 2 ЗЗД)",
                  },
                  { value: "principal", label: "Само главницата" },
                ]}
              />
            </div>
          ) : null}
        </div>
      </div>

      {computed && "error" in computed ? (
        <p role="alert" className="border border-late p-3 text-late">
          {computed.error}
        </p>
      ) : null}
      {result ? (
        <div className="grid gap-5" aria-live="polite">
          <p className="hidden print:block">
            Законна лихва по чл. 86 ЗЗД върху {money(principal)} от {day(from)}{" "}
            до {day(to)} включително. Изчислено на {day(today)} в pakto.net.
          </p>
          <div className="grid border border-ink sm:grid-cols-2">
            <div className="grid content-start gap-1 p-4">
              <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                Законна лихва · {result.days}{" "}
                {result.days === 1 ? "ден" : "дни"}
              </span>
              <b className="font-mono text-2xl tracking-tight">
                {money(result.interest)}
              </b>
            </div>
            <div className="grid content-start gap-1 border-ink p-4 max-sm:border-t sm:border-l">
              <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                Дължи се към {day(to)}
              </span>
              <b className="font-mono text-2xl tracking-tight">
                {money(roundCents(result.leftPrincipal + result.leftInterest))}
              </b>
              <span className="text-sm text-muted-foreground">
                {money(result.leftPrincipal)} главница и{" "}
                {money(result.leftInterest)} лихва
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full sm:min-w-[30rem] text-left text-sm">
              <thead>
                <tr className="border-b border-ink">
                  <th className="py-2 pr-3 font-medium">Период</th>
                  <th className="py-2 pr-3 text-right font-medium max-sm:hidden print:table-cell">
                    Дни
                  </th>
                  <th className="py-2 pr-3 text-right font-medium max-sm:hidden print:table-cell">
                    Върху
                  </th>
                  <th className="py-2 pr-3 text-right font-medium max-sm:hidden print:table-cell">
                    Процент
                  </th>
                  <th className="py-2 text-right font-medium">Лихва</th>
                </tr>
              </thead>
              <tbody className="font-mono text-[0.8125rem]">
                {result.periods.flatMap((period) =>
                  period.segments.map((item) => (
                    <tr key={item.from} className="border-b">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {day(item.from)}–{day(item.to)}
                        {/* On a phone the other columns do not fit: they go under the period. */}
                        <span className="block font-sans text-muted-foreground sm:hidden print:hidden">
                          {item.days} {item.days === 1 ? "ден" : "дни"} ·{" "}
                          {percent(item.rate)} върху{" "}
                          {formatAmount(period.principal)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right max-sm:hidden print:table-cell">
                        {item.days}
                      </td>
                      <td className="py-2 pr-3 text-right whitespace-nowrap max-sm:hidden print:table-cell">
                        {formatAmount(period.principal)}
                      </td>
                      <td className="py-2 pr-3 text-right whitespace-nowrap max-sm:hidden print:table-cell">
                        {percent(item.rate)}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {formatAmount(item.interest)}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          {result.payments.length ? (
            <ul className="grid gap-1 text-sm">
              {result.payments.map((item, index) => (
                <li key={`${item.date}-${index}`}>
                  Платени {money(item.amount)} на {day(item.date)}:{" "}
                  {[
                    item.toInterest ? `${money(item.toInterest)} за лихва` : "",
                    item.toPrincipal
                      ? `${money(item.toPrincipal)} за главница`
                      : "",
                    item.over ? `${money(item.over)} в повече` : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  .
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-3 border-t pt-5 sm:flex sm:items-center sm:justify-between print:hidden">
            <button
              type="button"
              className="btn"
              onClick={() => window.print()}
            >
              <Printer className="size-4" /> Отпечатайте
            </button>
            <LegalSignupLink className="mf-when-out btn p">
              Пазете сметките в делото <ArrowRight className="size-4" />
            </LegalSignupLink>
            <Link href="/app/projects" className="mf-when-in btn p">
              Към делата <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : null}
      {latest ? (
        <p className="text-xs text-muted-foreground">
          Процентът от {day(latest.from)} е{" "}
          {percent(latest.base + latest.margin)} (
          {latest.source === "ecb" ? "лихвата на ЕЦБ" : "ОЛП на БНБ"}{" "}
          {percent(latest.base)} + {latest.margin} пункта). Проверете сметката
          преди подаване.
        </p>
      ) : null}
    </section>
  );
}
