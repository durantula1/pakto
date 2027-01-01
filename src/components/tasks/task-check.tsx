"use client";

import { Check } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { offerStageDone } from "@/components/tasks/stage-ready";
import { cn } from "@/lib/utils";
import { setTaskStatusAction } from "@/modules/tasks/actions";
import type { TaskItem, TaskStatus } from "@/modules/tasks/labels";

/**
 * The box in front of a task: one tap finishes it, and "Върни" in the notice brings it back to the
 * status it had. The tap area is larger than the box, for a thumb.
 */
export function TaskCheck({
  task,
  className,
}: {
  task: Pick<TaskItem, "id" | "title" | "status" | "canEdit">;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [status, showStatus] = useOptimistic<TaskStatus>(task.status);
  const done = status === "done";

  function move(next: TaskStatus, undo?: TaskStatus) {
    startTransition(async () => {
      showStatus(next);
      const formData = new FormData();
      formData.set("taskId", task.id);
      formData.set("status", next);
      const result = await setTaskStatusAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (undo)
        toast.success(`Готово: ${task.title}`, {
          action: { label: "Върни", onClick: () => move(undo) },
        });
      offerStageDone(result.stageReady);
    });
  }

  return (
    <CheckBoxButton
      done={done}
      title={task.title}
      disabled={!task.canEdit || pending}
      onClick={() =>
        done
          ? move("todo")
          : move("done", task.status === "done" ? "todo" : task.status)
      }
      className={className}
    />
  );
}

/** The box itself, for anything finished with one tap. */
export function CheckBoxButton({
  done,
  title,
  disabled,
  onClick,
  className,
}: {
  done: boolean;
  title: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Върни „${title}“` : `Готово: ${title}`}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "group/check grid size-12 shrink-0 place-items-center focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-6 place-items-center border border-ink",
          done ? "bg-ok text-white" : "bg-card group-hover/check:bg-muted",
        )}
      >
        {done ? <Check className="size-4" /> : null}
      </span>
    </button>
  );
}
