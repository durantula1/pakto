"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { longDay } from "@/components/cases/deadline-fields";
import { offerPush } from "@/components/push/offer";
import { Button } from "@/components/ui/button";
import {
  dropDeadlineDraft,
  readDeadlineDraft,
  type DeadlineDraft,
} from "@/lib/deadline-draft";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { saveEventAction } from "@/modules/calendar/actions";

/** The deadline counted on the public calculator before signing in, one press away from the calendar. */
export function DeadlineDraftCard() {
  const [draft, setDraft] = useState<DeadlineDraft | null>(null);
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const kept = readDeadlineDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only in the browser
    if (kept && kept.due >= sofiaTodayIso()) setDraft(kept);
    else if (kept) dropDeadlineDraft();
  }, []);
  if (!draft) return null;

  function save(item: DeadlineDraft) {
    const form = new FormData();
    form.set("kind", "deadline");
    form.set("title", item.title.slice(0, 200));
    form.set("date", item.due);
    form.set("time", "17:00");
    form.set("notes", item.notes.slice(0, 2000));
    form.append("reminder", "10080");
    form.append("reminder", "1440");
    startSaving(async () => {
      const saved = await saveEventAction(form);
      if (saved.error) {
        toast.error(saved.error);
        return;
      }
      dropDeadlineDraft();
      setDraft(null);
      toast.success("Срокът е в календара");
      offerPush();
      router.refresh();
    });
  }

  return (
    <section
      aria-label="Срок от калкулатора"
      className="grid gap-4 border border-l-4 border-ink border-l-blue bg-card p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5"
    >
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          Сметна го в калкулатора
        </p>
        <h2 className="text-lg font-bold tracking-tight">{draft.title}</h2>
        <p className="text-sm first-letter:uppercase">{longDay(draft.due)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="h-11 px-4"
          isDisabled={saving}
          onPress={() => save(draft)}
        >
          {saving ? "Моля, изчакай…" : "Запиши в календара"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          isDisabled={saving}
          onPress={() => {
            dropDeadlineDraft();
            setDraft(null);
          }}
        >
          Не ми трябва
        </Button>
      </div>
    </section>
  );
}
