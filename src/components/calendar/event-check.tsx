"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { CheckBoxButton } from "@/components/tasks/task-check";
import { checkEventAction } from "@/modules/calendar/actions";

/** The box of a task or deadline in "Днес": one tap finishes it, "Върни" in the notice brings it back. */
export function EventCheck({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  const [done, showDone] = useOptimistic(false);

  function move(next: boolean) {
    startTransition(async () => {
      showDone(next);
      const formData = new FormData();
      formData.set("eventId", id);
      formData.set("done", String(next));
      const result = await checkEventAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (next)
        toast.success(`Готово: ${title}`, {
          action: { label: "Върни", onClick: () => move(false) },
        });
    });
  }

  return (
    <CheckBoxButton
      done={done}
      title={title}
      disabled={pending}
      onClick={() => move(!done)}
      className="-mr-3"
    />
  );
}
