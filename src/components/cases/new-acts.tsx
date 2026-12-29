"use client";

import Link from "next/link";
import { useState } from "react";

import {
  ActDeadlineSheet,
  type ActForDeadline,
} from "@/components/cases/act-deadline-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import {
  askActLaterAction,
  dismissActAction,
} from "@/modules/epep/act-actions";
import { actName } from "@/modules/epep/acts";

export type NewAct = ActForDeadline & {
  projectId: string;
  projectName: string;
  court: string | null;
  /** The published text, once the court has put it out. */
  documentId: string | null;
};

const SHOWN = 2;

/** "Нов акт" on the lawyer's first screen: one question, whether it was served, and the deadline from the answer. */
export function NewActs({ acts, today }: { acts: NewAct[]; today: string }) {
  const [all, setAll] = useState(false);
  const [chosen, setChosen] = useState<NewAct | null>(null);
  const [open, setOpen] = useState(false);
  if (!acts.length && !chosen) return null;
  return (
    <section aria-label="Нови актове" className="grid gap-3">
      {(all ? acts : acts.slice(0, SHOWN)).map((act) => (
        <article
          key={act.id}
          className="grid gap-4 border border-l-4 border-ink border-l-blue bg-card p-4 sm:flex sm:items-end sm:justify-between sm:gap-6 sm:p-5"
        >
          <div className="min-w-0">
            <Badge variant="info-soft">Нов акт</Badge>
            <h2 className="mt-2 text-lg font-bold tracking-tight">
              <Link
                href={`/app/projects/${act.projectId}?tab=proceedings`}
                className="hover:underline"
              >
                {actName(act)}
                {act.signedOn
                  ? ` от ${act.signedOn.split("-").reverse().join(".")}`
                  : ""}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              {[act.projectName, act.court].filter(Boolean).join(" · ")}
            </p>
            {act.documentId ? (
              <a
                href={`/api/documents/${act.documentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex min-h-9 items-center text-sm font-medium text-blue underline-offset-4 hover:underline"
              >
                Прочети акта
              </a>
            ) : null}
          </div>
          <div className="grid shrink-0 gap-2">
            <p className="font-semibold">Връчено ли ти е?</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                className="h-11 px-4"
                onPress={() => {
                  setChosen(act);
                  setOpen(true);
                }}
              >
                Да, избери дата
              </Button>
              <ActionForm
                action={askActLaterAction}
                success="Ще попитаме пак след 3 дни"
                className="grid gap-1"
              >
                <input type="hidden" name="actId" value={act.id} />
                <ActionSubmit variant="outline" className="h-11 px-4">
                  Още не, питай ме пак
                </ActionSubmit>
              </ActionForm>
            </div>
            <ActionForm action={dismissActAction} success="Добре, без срок">
              <input type="hidden" name="actId" value={act.id} />
              <button
                type="submit"
                className="min-h-9 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Не ми трябва срок
              </button>
            </ActionForm>
          </div>
        </article>
      ))}
      {acts.length > SHOWN && !all ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-11 justify-self-start text-sm font-medium text-blue underline-offset-4 hover:underline"
        >
          Покажи всички нови актове ({acts.length})
        </button>
      ) : null}
      {chosen ? (
        <ActDeadlineSheet
          key={chosen.id}
          act={chosen}
          today={today}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
    </section>
  );
}
