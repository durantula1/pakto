"use client";

import { BellRing } from "lucide-react";

import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { remindPaymentAction } from "@/modules/finance/actions";
import { cn } from "@/lib/utils";

/** "Напомни": one email to the client about an unpaid installment or fee, at most once a day. */
export function RemindPayment({
  projectId,
  installmentId,
  remindedOn,
  label = "Напомни",
  className,
}: {
  projectId: string;
  installmentId: string;
  /** The last reminder, already formatted. */
  remindedOn: string | null;
  label?: string;
  className?: string;
}) {
  return (
    <ActionForm
      action={remindPaymentAction}
      success="Напомнянето е изпратено"
      className={cn("flex flex-col gap-1 max-sm:w-full", className)}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="installmentId" value={installmentId} />
      <ActionSubmit variant="outline" className="h-9 gap-2">
        <BellRing className="size-4" /> {label}
      </ActionSubmit>
      {remindedOn ? (
        <p className="text-center text-xs text-muted-foreground">
          напомнено {remindedOn}
        </p>
      ) : null}
    </ActionForm>
  );
}
