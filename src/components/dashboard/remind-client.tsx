"use client";

import { BellRing } from "lucide-react";

import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { remindFeeConfirmationAction } from "@/modules/cases/fee-actions";
import { remindDocumentsAction } from "@/modules/document-requests/actions";

/** "Напомни" in "Очаква се от клиент": one letter for everything of that kind in the case, once a day. */
export function RemindClient({
  projectId,
  what,
}: {
  projectId: string;
  what: "documents" | "fees";
}) {
  return (
    <ActionForm
      action={
        what === "documents"
          ? remindDocumentsAction
          : remindFeeConfirmationAction
      }
      success="Напомнянето е изпратено"
      className="flex max-w-36 shrink-0 flex-col gap-1"
    >
      <input type="hidden" name="projectId" value={projectId} />
      <ActionSubmit variant="outline" className="h-10 gap-2 border-border">
        <BellRing className="size-4" /> Напомни
      </ActionSubmit>
    </ActionForm>
  );
}
