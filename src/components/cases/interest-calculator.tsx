"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Percent } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  BGN_PER_EUR,
  computeLegalInterest,
  computeStateFee,
  feeOptions,
  roundCents,
  type FeeKind,
  type LegalRate,
} from "@/lib/legal-interest";
import { formatAmount } from "@/lib/money";
import { addNoteAction } from "@/modules/notes/actions";

const shortDate = (date: string) => date.split("-").reverse().join(".");
const percent = (value: number) =>
  `${value.toLocaleString("bg-BG", { maximumFractionDigits: 3 })} %`;

/** Parses "10 000,50" or "10000.50" as typed in Bulgaria. */
function parseAmount(value: string) {
  const clean = value.replace(/[\s ]/g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
}

/**
 * "Изчисли лихва": legal interest for each half-year at its own rate, the state fee for the claim, and the
 * total, saved to the case as an internal note.
 */
export function InterestCalculator({
  projectId,
  rates,
  today,
  canSave,
}: {
  projectId: string;
  rates: LegalRate[];
  today: string;
  canSave: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [principalText, setPrincipalText] = useState("");
  const [currency, setCurrency] = useState<"EUR" | "BGN">("EUR");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(today);
  const [feeKind, setFeeKind] = useState<FeeKind | "none">("claim");
  const [electronic, setElectronic] = useState(false);
  const [showSegments, setShowSegments] = useState(false);
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  const principal = parseAmount(principalText);
  const symbol = currency === "EUR" ? "€" : "лв.";
  const computed = useMemo(() => {
    if (!principalText || !from || !to) return null;
    if (!(principal > 0))
      return { error: "Въведи сумата като число, напр. 10 000,00." };
    try {
      return { result: computeLegalInterest(rates, principal, from, to) };
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : "Не става." };
    }
  }, [rates, principal, principalText, from, to]);
  const result = computed && "result" in computed ? computed.result : null;
  // The claim's price is the principal plus the interest claimed; fees are in euro since 01.01.2026.
  const claimEur = result
    ? roundCents(
        (principal + result.interest) / (currency === "BGN" ? BGN_PER_EUR : 1),
      )
    : null;
  const fee =
    claimEur !== null && feeKind !== "none"
      ? computeStateFee(feeKind, claimEur, electronic)
      : null;
  const latest = rates.at(-1);

  function save() {
    if (!result || claimEur === null) return;
    const lines = [
      `Законна лихва върху ${formatAmount(principal)} ${symbol} от ${shortDate(from)} до ${shortDate(to)} (${result.days} дни): ${formatAmount(result.interest)} ${symbol}.`,
      ...result.segments.map(
        (item) =>
          `· ${shortDate(item.from)}–${shortDate(item.to)}: ${item.days} дни × ${percent(item.rate)} = ${formatAmount(item.interest)} ${symbol}`,
      ),
      `Главница и лихва: ${formatAmount(roundCents(principal + result.interest))} ${symbol}${currency === "BGN" ? ` (${formatAmount(claimEur)} € по курс ${BGN_PER_EUR})` : ""}.`,
    ];
    if (fee) {
      const label = feeOptions.find((item) => item.value === feeKind)!.label;
      lines.push(
        `Държавна такса, ${label.toLowerCase()}: ${formatAmount(fee.now)} €${fee.later !== null ? `, и още ${formatAmount(fee.later)} € при допускане` : ""}${electronic ? " (подаване през ЕПЕП, −15 %)" : ""}. ${fee.basis}.`,
      );
    }
    lines.push("Изчислено в Pakto, проверете преди подаване.");
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("body", lines.join("\n"));
    startSaving(async () => {
      const saved = await addNoteAction({}, form);
      if (saved.error) toast.error(saved.error);
      else {
        toast.success("Изчислението е в бележките на делото");
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" className="min-h-10 gap-2 px-4">
        <Percent className="size-4" /> Изчисли лихва
      </Button>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="text-lg font-semibold">
            Изчисли лихва и такса
          </SheetTitle>
          <SheetDescription>
            Законна лихва по чл. 86 ЗЗД за всеки ден от началната до крайната
            дата, включително. Всяко полугодие е със своя процент.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-6 pb-8 text-sm">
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
            <label className="grid gap-1.5 font-medium">
              Валута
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
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 font-medium">
              Лихва от
              <Input
                type="date"
                min="2005-01-01"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-11"
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              До (включително)
              <Input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-11"
              />
            </label>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Началото обикновено е денят след падежа.
          </p>
          <label className="grid gap-1.5 font-medium">
            Държавна такса за
            <FormSelect
              aria-label="Държавна такса за"
              value={feeKind}
              onChange={(value) => setFeeKind(value as FeeKind | "none")}
              className="h-11"
              options={[
                ...feeOptions.map(({ value, label }) => ({ value, label })),
                { value: "none", label: "Без такса" },
              ]}
            />
          </label>
          {feeKind !== "none" ? (
            <Checkbox isSelected={electronic} onChange={setElectronic}>
              Подава се през ЕПЕП (такса −15 %, чл. 73, ал. 4 ГПК)
            </Checkbox>
          ) : null}

          {computed && "error" in computed ? (
            <p className="border border-late p-3 text-late">{computed.error}</p>
          ) : null}
          {result && claimEur !== null ? (
            <div className="grid border border-ink">
              <div className="grid gap-1 p-4">
                <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                  Лихва · {result.days} дни
                </span>
                <b className="font-mono text-2xl tracking-tight">
                  {formatAmount(result.interest)} {symbol}
                </b>
                <button
                  type="button"
                  onClick={() => setShowSegments(!showSegments)}
                  className="justify-self-start text-xs text-blue underline-offset-2 hover:underline"
                >
                  {showSegments ? "Скрий по полугодия" : "По полугодия"}
                </button>
                {showSegments ? (
                  <ul className="mt-1 grid gap-1 font-mono text-xs">
                    {result.segments.map((item) => (
                      <li
                        key={item.from}
                        className="flex justify-between gap-3"
                      >
                        <span>
                          {shortDate(item.from)}–{shortDate(item.to)} ·{" "}
                          {item.days} д. · {percent(item.rate)}
                        </span>
                        <span>{formatAmount(item.interest)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div className="grid gap-1 border-t border-ink p-4">
                <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                  Главница и лихва
                </span>
                <b className="font-mono text-lg">
                  {formatAmount(roundCents(principal + result.interest))}{" "}
                  {symbol}
                </b>
                {currency === "BGN" ? (
                  <span className="text-xs text-muted-foreground">
                    = {formatAmount(claimEur)} € по курс {BGN_PER_EUR}
                  </span>
                ) : null}
              </div>
              {fee ? (
                <div className="grid gap-1 border-t border-ink p-4">
                  <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                    Държавна такса
                  </span>
                  <b className="font-mono text-lg">{formatAmount(fee.now)} €</b>
                  {fee.later !== null ? (
                    <span className="text-xs">
                      и {formatAmount(fee.later)} € след допускане до касация
                    </span>
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {fee.basis}.
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
          {latest ? (
            <p className="text-xs text-muted-foreground">
              Процентът от {shortDate(latest.from)} е{" "}
              {percent(latest.base + latest.margin)} (
              {latest.source === "ecb" ? "лихвата на ЕЦБ" : "ОЛП на БНБ"}{" "}
              {percent(latest.base)} + {latest.margin} пункта). Сумите са
              ориентировъчни, проверете преди подаване.
            </p>
          ) : null}
          {canSave ? (
            <Button
              type="button"
              isDisabled={!result || saving}
              onPress={save}
              className="h-11"
            >
              {saving ? "Моля, изчакай…" : "Запази в бележките на делото"}
            </Button>
          ) : null}
        </div>
      </SheetContent>
    </SheetTrigger>
  );
}
