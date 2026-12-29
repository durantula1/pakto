"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  DeadlineFromField,
  DeadlineKindField,
  DeadlineResultBox,
  daysUntil,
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
import { saveActDeadlineAction } from "@/modules/epep/act-actions";
import { actName } from "@/modules/epep/acts";

export type ActForDeadline = {
  id: string;
  kind: string | null;
  number: string | null;
  signedOn: string | null;
  /** An id from `deadlineTemplates` that usually follows this act; "" lets the lawyer choose. */
  suggested: string;
};

/** The day the act was served, the usual period for it and the last day. Saved only by "Запиши срока". */
export function ActDeadlineSheet({
  act,
  today,
  open,
  onOpenChange,
}: {
  act: ActForDeadline;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <SheetContent
      isOpen={open}
      onOpenChange={onOpenChange}
      side="right"
      className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
    >
      <SheetHeader className="px-6 pt-6">
        <SheetTitle className="text-lg font-semibold">
          Срок по акта
        </SheetTitle>
        <SheetDescription>
          {actName(act)}
          {act.signedOn
            ? ` от ${act.signedOn.split("-").reverse().join(".")}`
            : ""}
        </SheetDescription>
      </SheetHeader>
      <ActDeadlineForm
        act={act}
        today={today}
        onSaved={() => onOpenChange(false)}
      />
    </SheetContent>
  );
}

function ActDeadlineForm({
  act,
  today,
  onSaved,
}: {
  act: ActForDeadline;
  today: string;
  onSaved: () => void;
}) {
  const state = useDeadline(act.suggested);
  const { result } = state;
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  function save() {
    const form = new FormData();
    form.set("actId", act.id);
    form.set("servedOn", state.from);
    form.set("templateId", state.templateId);
    form.set("amount", String(state.amount));
    form.set("unit", state.unit);
    startSaving(async () => {
      const saved = await saveActDeadlineAction(form);
      if (saved.error) toast.error(saved.error);
      else {
        toast.success("Срокът е в календара");
        offerPush();
        onSaved();
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-4 px-6 pb-8 text-sm">
      <DeadlineFromField state={state} min={act.signedOn ?? undefined} />
      <DeadlineKindField state={state} />
      {result ? <DeadlineResultBox result={result} today={today} /> : null}
      <Button
        type="button"
        isDisabled={!result || saving || daysUntil(result.due, today) < 0}
        onPress={save}
        className="h-11"
      >
        {saving ? "Моля, изчакай…" : "Запиши срока"}
      </Button>
      {act.suggested ? (
        <p className="text-xs text-muted-foreground">
          Срокът е предложен според вида на акта и делото. Провери го, преди да
          го запишеш.
        </p>
      ) : null}
    </div>
  );
}
