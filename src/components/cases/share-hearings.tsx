"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { shareHearingsAction } from "@/modules/cases/actions";

/** One switch per case: the client sees the hearings from ЕПЕП and hears about every change in them. */
export function ShareHearings({
  projectId,
  on,
  hasEmail,
  canManage,
}: {
  projectId: string;
  on: boolean;
  hasEmail: boolean;
  canManage: boolean;
}) {
  const [shown, setShown] = useState(on);
  const [saving, start] = useTransition();
  const router = useRouter();
  return (
    <div className="border border-ink bg-card p-4">
      <Checkbox
        isSelected={shown}
        isDisabled={!canManage || saving}
        onChange={(next) => {
          setShown(next);
          start(async () => {
            const form = new FormData();
            form.set("projectId", projectId);
            form.set("on", next ? "1" : "0");
            const saved = await shareHearingsAction(form);
            if (saved.error) {
              setShown(!next);
              toast.error(saved.error);
            } else {
              toast.success(
                next
                  ? "Клиентът вижда заседанията"
                  : "Заседанията са скрити от клиента",
              );
              router.refresh();
            }
          });
        }}
      >
        <span className="font-semibold">
          Клиентът вижда заседанията от съда
        </span>
        <span className="mt-0.5 block text-muted-foreground">
          {shown && !hasEmail
            ? "Клиентът няма имейл, затова ги вижда само в личния си линк. Добави имейл, за да научава и за промените."
            : "Щом съдът насрочи, премести или отмени заседание, той получава имейл. Актовете остават само за теб."}
        </span>
      </Checkbox>
    </div>
  );
}
