"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Calculator } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  computeDeadline,
  deadlineTemplates,
  type DeadlineUnit,
} from "@/lib/legal-deadlines";
import { saveEventAction } from "@/modules/calendar/actions";

const dayFormat = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const show = (date: string) => dayFormat.format(new Date(`${date}T12:00:00Z`));

/**
 * Срочник: the deadline from the day of service, moved past weekends and holidays, then one tap puts
 * it in the calendar with reminders a week and a day before.
 */
export function DeadlineCalculator({
  projectId,
  proceedings,
  today,
  calendar,
}: {
  projectId: string;
  proceedings: { id: string; label: string }[];
  today: string;
  calendar: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Both are chosen by the lawyer: a preset basis or date would put a wrong deadline in the calendar.
  const [templateId, setTemplateId] = useState("");
  const [from, setFrom] = useState("");
  const [amount, setAmount] = useState(7);
  const [unit, setUnit] = useState<DeadlineUnit>("days");
  const [proceedingId, setProceedingId] = useState(
    proceedings.at(-1)?.id ?? "",
  );
  const [saving, startSaving] = useTransition();
  const router = useRouter();
  const template = deadlineTemplates.find((item) => item.id === templateId);
  const result = useMemo(
    () =>
      from && templateId
        ? computeDeadline(
            from,
            template?.amount ?? amount,
            template?.unit ?? unit,
          )
        : null,
    [from, templateId, template, amount, unit],
  );
  const daysLeft = result
    ? Math.round(
        (Date.parse(`${result.due}T00:00:00Z`) -
          Date.parse(`${today}T00:00:00Z`)) /
          86_400_000,
      )
    : null;
  const title = template?.label ?? "Срок";

  function add() {
    if (!result) return;
    const form = new FormData();
    form.set("kind", "deadline");
    form.set("title", title);
    form.set("date", result.due);
    form.set("time", "17:00");
    form.set("projectId", projectId);
    if (proceedingId) form.set("proceedingId", proceedingId);
    form.set(
      "notes",
      `${template ? `${template.basis}. ` : ""}Връчено на ${show(from)}.${result.moved.length ? ` Изтичаше на ${show(result.nominal)} (${result.moved.map((item) => item.reason).join(", ")}), пренесено на следващия работен ден.` : ""}`,
    );
    form.append("reminder", "10080");
    form.append("reminder", "1440");
    startSaving(async () => {
      const saved = await saveEventAction(form);
      if (saved.error) toast.error(saved.error);
      else {
        toast.success("Срокът е в календара");
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" className="min-h-10 gap-2 px-4">
        <Calculator className="size-4" /> Изчисли срок
      </Button>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="text-lg font-semibold">
            Изчисли срок
          </SheetTitle>
          <SheetDescription>
            Денят на връчване не се брои. Срок, който изтича в почивен ден, се
            пренася на следващия работен ден.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-6 pb-8 text-sm">
          <label className="grid min-w-0 gap-1.5 font-medium">
            Какъв срок
            <FormSelect
              aria-label="Какъв срок"
              value={templateId}
              onChange={setTemplateId}
              placeholder="Избери основание"
              className="h-auto min-h-11 py-2 whitespace-normal *:data-[slot=select-value]:line-clamp-3"
              options={[
                ...deadlineTemplates.map((item) => ({
                  value: item.id,
                  label: `${item.group.split(" ")[0]} · ${item.label} (${item.amount} ${item.unit === "months" ? (item.amount === 1 ? "месец" : "месеца") : item.unit === "weeks" ? (item.amount === 1 ? "седмица" : "седмици") : "дни"})`,
                })),
                { value: "custom", label: "Друг срок…" },
              ]}
            />
          </label>
          {templateId === "custom" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="grid min-w-0 gap-1.5 font-medium">
                Колко
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={amount}
                  onChange={(event) =>
                    setAmount(Math.max(1, Number(event.target.value) || 1))
                  }
                  className="h-11"
                />
              </label>
              <label className="grid min-w-0 gap-1.5 font-medium">
                В
                <FormSelect
                  aria-label="Мерна единица"
                  value={unit}
                  onChange={(next) => setUnit(next as DeadlineUnit)}
                  className="h-11"
                  options={[
                    { value: "days", label: "дни" },
                    { value: "weeks", label: "седмици" },
                    { value: "months", label: "месеца" },
                  ]}
                />
              </label>
            </div>
          ) : template ? (
            <p className="text-muted-foreground">{template.basis}</p>
          ) : null}
          <label className="grid min-w-0 gap-1.5 font-medium">
            Връчено на
            <Input
              type="date"
              value={from}
              max={today}
              onChange={(event) => setFrom(event.target.value)}
              className="h-11"
            />
          </label>
          {proceedings.length ? (
            <label className="grid min-w-0 gap-1.5 font-medium">
              Производство
              <FormSelect
                aria-label="Производство"
                value={proceedingId}
                onChange={setProceedingId}
                className="h-auto min-h-11 py-2 whitespace-normal *:data-[slot=select-value]:line-clamp-3"
                options={proceedings.map((item) => ({
                  value: item.id,
                  label: item.label,
                }))}
              />
            </label>
          ) : null}
          {result ? (
            <div className="grid gap-1 border border-ink p-4">
              <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                Последен ден
              </span>
              <b className="text-2xl tracking-tight text-late first-letter:uppercase">
                {show(result.due)}
              </b>
              {result.moved.length ? (
                <span className="text-muted-foreground">
                  Изтичаше на {show(result.nominal)}:{" "}
                  {result.moved.map((item) => item.reason).join(", ")}.
                  Пренесено на следващия работен ден.
                </span>
              ) : null}
              {daysLeft !== null && daysLeft < 0 ? (
                <span className="font-medium text-late">
                  Срокът вече е изтекъл.
                </span>
              ) : daysLeft !== null && daysLeft <= 1 ? (
                <span className="font-medium text-late">
                  Изтича {daysLeft === 0 ? "днес" : "утре"}. Напомнянето ще
                  тръгне веднага след запазване.
                </span>
              ) : daysLeft !== null && daysLeft < 7 ? (
                <span className="text-muted-foreground">
                  До срока има по-малко от седмица: напомнянето отпреди седмица
                  тръгва веднага, другото е ден преди срока.
                </span>
              ) : null}
              <span className="text-xs text-muted-foreground">
                Провери за отработни съботи и извънредни почивни дни, обявени от
                Министерския съвет.
              </span>
            </div>
          ) : null}
          {calendar ? (
            <Button
              type="button"
              isDisabled={!result || saving || (daysLeft ?? 0) < 0}
              onPress={add}
              className="h-11"
            >
              {saving ? "Моля, изчакай…" : "Добави в календара"}
            </Button>
          ) : (
            <p className="text-muted-foreground">
              Включи модул „Календар“, за да добавяш сроковете с напомняне.
            </p>
          )}
        </div>
      </SheetContent>
    </SheetTrigger>
  );
}
