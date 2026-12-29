"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  DeadlineFromField,
  DeadlineKindField,
  DeadlineResultBox,
  daysUntil,
  deadlineNotes,
  useDeadline,
} from "@/components/cases/deadline-fields";
import { offerPush } from "@/components/push/offer";
import { Button } from "@/components/ui/button";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { saveEventAction } from "@/modules/calendar/actions";

/**
 * "Изчисли срок": the deadline from the day of service, moved past weekends and holidays, then one tap puts
 * it in the calendar with reminders a week and a day before.
 */
export function DeadlineCalculator({
  projectId,
  open,
  onOpenChange: setOpen,
  proceedings,
  today,
  calendar,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proceedings: { id: string; label: string }[];
  today: string;
  calendar: boolean;
}) {
  const state = useDeadline();
  const { result } = state;
  const [proceedingId, setProceedingId] = useState(
    proceedings.at(-1)?.id ?? "",
  );
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  function add() {
    if (!result) return;
    const form = new FormData();
    form.set("kind", "deadline");
    form.set("title", state.title);
    form.set("date", result.due);
    form.set("time", "17:00");
    form.set("projectId", projectId);
    if (proceedingId) form.set("proceedingId", proceedingId);
    form.set("notes", deadlineNotes(state, state.from, result));
    form.append("reminder", "10080");
    form.append("reminder", "1440");
    startSaving(async () => {
      const saved = await saveEventAction(form);
      if (saved.error) toast.error(saved.error);
      else {
        toast.success("Срокът е в календара");
        offerPush();
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <SheetContent
      isOpen={open}
      onOpenChange={setOpen}
      side="right"
      className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
    >
      <SheetHeader className="px-6 pt-6">
        <SheetTitle className="text-lg font-semibold">Изчисли срок</SheetTitle>
        <SheetDescription>
          Денят на връчване не се брои. Срок, който изтича в почивен ден, се
          пренася на следващия работен ден.
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-4 px-6 pb-8 text-sm">
        <DeadlineKindField state={state} />
        <DeadlineFromField state={state} />
        {proceedings.length ? (
          <div className="grid min-w-0 gap-1.5 font-medium">
            <span>Производство</span>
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
          </div>
        ) : null}
        {result ? <DeadlineResultBox result={result} today={today} /> : null}
        {calendar ? (
          <Button
            type="button"
            isDisabled={!result || saving || daysUntil(result.due, today) < 0}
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
  );
}
