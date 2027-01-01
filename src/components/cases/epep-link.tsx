"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { RefreshCw } from "lucide-react";

import { ActDeadlineSheet } from "@/components/cases/act-deadline-sheet";
import { Button } from "@/components/ui/button";
import {
  EpepFinder,
  EpepFoundCard,
  bgDate as bg,
  type EpepFound,
} from "@/components/cases/epep-finder";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { useRouter, useSearchParams } from "next/navigation";

import {
  cancelEpepFilingAction,
  checkEpepFilingAction,
  linkEpepCaseAction,
  syncEpepCaseAction,
} from "@/modules/epep/actions";

export type EpepActView = {
  id: string;
  kind: string | null;
  number: string | null;
  signedOn: string | null;
  inPowerOn: string | null;
  /** The published text, saved among the case's documents. */
  documentId: string | null;
  /** The court has not published it. */
  missing: boolean;
  /** The last day of the deadline made from this act. */
  deadlineOn: string | null;
  /** The usual deadline ("" = the lawyer chooses); null when the act carries none. */
  suggested: string | null;
};
export type EpepView = {
  linked: boolean;
  judge: string | null;
  gid: string | null;
  syncedAt: string | null;
  error: string | null;
  failures: number;
  /** A filed claim waiting for its case number. */
  filing: {
    number: string;
    court: string | null;
    checkedAt: string | null;
    note: string | null;
  } | null;
  acts: EpepActView[];
};

/** "Свържи със съдебно дело": finds the case in ЕПЕП by court, kind, number and year and keeps its hearings and acts up to date. */
export function EpepLink({
  proceedingId,
  epep,
  canManage,
  today,
}: {
  proceedingId: string;
  epep: EpepView;
  canManage: boolean;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<EpepFound | null>(null);
  const router = useRouter();
  // A notification about an act opens the case with ?act=…: its sheet is open from the start.
  const asked = useSearchParams().get("act");
  const askedAct = epep.acts.find(
    (act) => act.id === asked && act.suggested !== null && !act.deadlineOn,
  );
  const [chosen, setChosen] = useState<EpepActView | null>(askedAct ?? null);
  const [sheet, setSheet] = useState(Boolean(askedAct));
  const [allActs, setAllActs] = useState(
    epep.acts.findIndex((act) => act.id === asked) > 1,
  );

  if (epep.linked) {
    return (
      <div className="col-span-full grid gap-2 pl-10 text-sm">
        <div className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
          <span>
            ЕПЕП{epep.judge ? ` · съдия-докладчик ${epep.judge}` : ""}
            {epep.syncedAt
              ? ` · обновено ${epep.syncedAt}`
              : " · още не е прочетено"}
          </span>
          {canManage ? (
            <ActionForm action={syncEpepCaseAction} success="Обновено от ЕПЕП">
              <input type="hidden" name="proceedingId" value={proceedingId} />
              <SyncButton />
            </ActionForm>
          ) : null}
        </div>
        {epep.error ? (
          <p className="text-late">
            {epep.error}
            {epep.failures >= 6
              ? " Автоматичното четене е спряно. Прочети го ръчно с бутона ↻."
              : ""}
          </p>
        ) : null}
        {epep.acts.length ? (
          <ul className="grid gap-0.5">
            {(allActs ? epep.acts : epep.acts.slice(0, 2)).map((act) => (
              <li key={act.id} className="py-0.5">
                <span className="font-mono text-xs text-muted-foreground">
                  {bg(act.signedOn)}
                </span>{" "}
                {[act.kind, act.number ? `№ ${act.number}` : null]
                  .filter(Boolean)
                  .join(" ")}
                {act.inPowerOn ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · в сила от {bg(act.inPowerOn)}
                  </span>
                ) : null}
                {act.documentId ? (
                  <>
                    {" · "}
                    <a
                      href={`/api/documents/${act.documentId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-blue underline-offset-2 hover:underline"
                    >
                      Прочети
                    </a>
                  </>
                ) : act.missing ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · съдът не е публикувал текста
                  </span>
                ) : null}
                {act.suggested !== null ? (
                  <>
                    {" · "}
                    {act.deadlineOn ? (
                      <span className="text-muted-foreground">
                        срок до {act.deadlineOn}{" "}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setChosen(act);
                        setSheet(true);
                      }}
                      className="font-medium text-blue underline-offset-2 hover:underline max-md:min-h-9"
                    >
                      {act.deadlineOn ? "Промени" : "Изчисли срок"}
                    </button>
                  </>
                ) : null}
              </li>
            ))}
            {epep.acts.length > 2 ? (
              <li>
                <button
                  type="button"
                  onClick={() => setAllActs((value) => !value)}
                  className="text-sm text-muted-foreground underline underline-offset-2"
                >
                  {allActs
                    ? "Скрий по-старите актове"
                    : `Още ${epep.acts.length - 2} акта`}
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
        {chosen ? (
          <ActDeadlineSheet
            key={chosen.id}
            act={{ ...chosen, suggested: chosen.suggested ?? "" }}
            today={today}
            open={sheet}
            onOpenChange={setSheet}
          />
        ) : null}
        {epep.gid ? (
          <a
            href={`https://ecase.justice.bg/Case/CaseDetail/${epep.gid}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit font-medium underline underline-offset-2"
          >
            Отвори делото в ЕПЕП ↗
          </a>
        ) : null}
      </div>
    );
  }
  if (epep.filing && !open) {
    return (
      <div className="col-span-full grid gap-2 pl-10 text-sm">
        <p>
          <span className="font-medium text-blue">Очаква образуване</span> · вх.
          № {epep.filing.number}
          {epep.filing.court ? ` · ${epep.filing.court}` : ""}
        </p>
        <p className="text-muted-foreground">
          Проверяваме в ЕПЕП всеки ден
          {epep.filing.checkedAt ? `, последно ${epep.filing.checkedAt}` : ""}.
        </p>
        {epep.filing.note ? (
          <p className="text-warn">{epep.filing.note}</p>
        ) : null}
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <ActionForm
              action={checkEpepFilingAction}
              success="Проверено в ЕПЕП"
            >
              <input type="hidden" name="proceedingId" value={proceedingId} />
              <ActionSubmit variant="outline" className="h-8 px-2 text-sm">
                Провери сега
              </ActionSubmit>
            </ActionForm>
            <Button
              type="button"
              variant="outline"
              onPress={() => setOpen(true)}
              className="h-8 px-2 text-sm"
            >
              Има номер на дело
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 px-2 text-sm"
                >
                  Спри следенето
                </Button>
              }
              title="Да спра ли следенето?"
              description={`Повече няма да проверяваме в ЕПЕП за вх. № ${epep.filing.number}.`}
              confirmLabel="Спри следенето"
              action={cancelEpepFilingAction}
              fields={{ proceedingId }}
              success="Следенето е спряно"
            />
          </div>
        ) : null}
      </div>
    );
  }
  if (!canManage) return null;
  if (!open) {
    return (
      <div className="col-span-full pl-10">
        <Button
          type="button"
          variant="outline"
          onPress={() => setOpen(true)}
          className="h-8 px-2 text-sm"
        >
          Свържи със съдебно дело
        </Button>
      </div>
    );
  }
  return (
    <div className="col-span-full grid gap-3 border border-ink p-4">
      <p className="text-sm text-muted-foreground">
        Заседанията и актовете се четат от публичната справка на ЕПЕП и влизат в
        календара. Там имената на страните са само инициали.
      </p>
      {found ? (
        <ActionForm
          action={linkEpepCaseAction}
          success="Делото е свързано"
          onSuccess={() => setOpen(false)}
          className="grid gap-3"
        >
          <input type="hidden" name="proceedingId" value={proceedingId} />
          <input type="hidden" name="courtId" value={found.query.courtId} />
          <input
            type="hidden"
            name="caseKindId"
            value={found.query.caseKindId}
          />
          <input type="hidden" name="regNumber" value={found.query.regNumber} />
          <input type="hidden" name="regYear" value={found.query.regYear} />
          <EpepFoundCard found={found} />
          <p className="text-sm">Това ли е Вашето дело?</p>
          <div className="flex gap-2">
            <ActionSubmit className="h-10">Да, свържи</ActionSubmit>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onPress={() => setFound(null)}
            >
              Не, назад
            </Button>
          </div>
        </ActionForm>
      ) : (
        <EpepFinder
          proceedingId={proceedingId}
          onFound={setFound}
          onCancel={() => setOpen(false)}
          onWatching={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

/** Reads the case from ЕПЕП again now; a small icon next to "обновено", since the cron does it daily. */
function SyncButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="ghost"
      size="icon-sm"
      isDisabled={pending}
      aria-label="Обнови от ЕПЕП сега"
      className="text-muted-foreground hover:text-foreground"
    >
      <RefreshCw className={pending ? "size-4 animate-spin" : "size-4"} />
    </Button>
  );
}
