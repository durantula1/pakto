"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import {
  linkEpepCaseAction,
  loadEpepListsAction,
  previewEpepCaseAction,
  syncEpepCaseAction,
  unlinkEpepCaseAction,
  type EpepPreview,
} from "@/modules/epep/actions";

export type EpepActView = {
  id: string;
  kind: string | null;
  number: string | null;
  signedOn: string | null;
  inPowerOn: string | null;
};
export type EpepView = {
  linked: boolean;
  judge: string | null;
  gid: string | null;
  syncedAt: string | null;
  error: string | null;
  failures: number;
  acts: EpepActView[];
};

const bg = (value: string | null) =>
  value ? value.split("-").reverse().join(".") : "";
type Lists = {
  courts: { id: number; name: string }[];
  kinds: { id: number; name: string }[];
};

/** "Свържи със съдебно дело": finds the case in ЕПЕП by court, kind, number and year and keeps its hearings and acts up to date. */
export function EpepLink({
  proceedingId,
  epep,
  canManage,
}: {
  proceedingId: string;
  epep: EpepView;
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<Lists | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<EpepPreview | null>(null);
  const [form, setForm] = useState({
    courtId: "",
    caseKindId: "",
    regNumber: "",
    regYear: String(new Date().getFullYear()),
  });
  const [loading, startLoading] = useTransition();

  function begin() {
    setOpen(true);
    setPreview(null);
    if (lists) return;
    startLoading(async () => {
      const result = await loadEpepListsAction();
      if (result.error || !result.courts || !result.kinds)
        setLoadError(result.error ?? "Списъкът не се зареди.");
      else setLists({ courts: result.courts, kinds: result.kinds });
    });
  }

  if (epep.linked) {
    return (
      <div className="col-span-full grid gap-2 pl-10 text-sm">
        <p className="text-muted-foreground">
          ЕПЕП{epep.judge ? ` · съдия-докладчик ${epep.judge}` : ""}
          {epep.syncedAt
            ? ` · обновено ${epep.syncedAt}`
            : " · още не е прочетено"}
        </p>
        {epep.error ? (
          <p className="text-late">
            {epep.error}
            {epep.failures >= 6
              ? " Автоматичното четене е спряно, натисни „Обнови“."
              : ""}
          </p>
        ) : null}
        {epep.acts.length ? (
          <ul className="grid gap-0.5">
            {epep.acts.map((act) => (
              <li key={act.id}>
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
              </li>
            ))}
          </ul>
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
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <ActionForm action={syncEpepCaseAction} success="Обновено от ЕПЕП">
              <input type="hidden" name="proceedingId" value={proceedingId} />
              <ActionSubmit variant="outline" className="h-8 px-2 text-sm">
                Обнови
              </ActionSubmit>
            </ActionForm>
            <ActionForm
              action={unlinkEpepCaseAction}
              success="Връзката с ЕПЕП е премахната"
            >
              <input type="hidden" name="proceedingId" value={proceedingId} />
              <ActionSubmit variant="outline" className="h-8 px-2 text-sm">
                Премахни връзката
              </ActionSubmit>
            </ActionForm>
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
          onPress={begin}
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
      {loadError ? <p className="text-sm text-late">{loadError}</p> : null}
      {loading || !lists ? (
        loadError ? null : (
          <p className="text-sm text-muted-foreground">Зареждам съдилищата…</p>
        )
      ) : preview ? (
        <ActionForm
          key="link"
          action={linkEpepCaseAction}
          success="Делото е свързано"
          onSuccess={() => setOpen(false)}
          className="grid gap-3"
        >
          <input type="hidden" name="proceedingId" value={proceedingId} />
          <input type="hidden" name="courtId" value={form.courtId} />
          <input type="hidden" name="caseKindId" value={form.caseKindId} />
          <input type="hidden" name="regNumber" value={form.regNumber} />
          <input type="hidden" name="regYear" value={form.regYear} />
          <div className="border-l-2 border-blue pl-3 text-sm">
            <p className="font-semibold">
              {preview.kind} № {preview.number}
            </p>
            <p>{preview.court}</p>
            <p className="text-muted-foreground">
              {[
                preview.judge ? `съдия-докладчик ${preview.judge}` : null,
                preview.panel,
                preview.formed ? `образувано ${bg(preview.formed)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {preview.restricted ? (
              <p className="text-warn">
                Делото е с ограничен достъп: в справката може да липсват
                заседания и актове.
              </p>
            ) : null}
          </div>
          <p className="text-sm">Това ли е Вашето дело?</p>
          <div className="flex gap-2">
            <ActionSubmit className="h-10">Да, свържи</ActionSubmit>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onPress={() => setPreview(null)}
            >
              Не, назад
            </Button>
          </div>
        </ActionForm>
      ) : (
        <ActionForm
          key="search"
          action={async (data) => {
            const result = await previewEpepCaseAction(data);
            if (result.preview) setPreview(result.preview);
            return result;
          }}
          success="Делото е намерено"
          redirects
          className="grid gap-3 sm:grid-cols-2"
        >
          <input type="hidden" name="proceedingId" value={proceedingId} />
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Съд
            <FormSelect
              name="courtId"
              aria-label="Съд"
              value={form.courtId}
              onChange={(courtId) =>
                setForm((state) => ({ ...state, courtId }))
              }
              placeholder="Избери съд"
              className="h-11"
              options={lists.courts.map((court) => ({
                value: String(court.id),
                label: court.name,
              }))}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Вид дело
            <FormSelect
              name="caseKindId"
              aria-label="Вид дело"
              value={form.caseKindId}
              onChange={(caseKindId) =>
                setForm((state) => ({ ...state, caseKindId }))
              }
              placeholder="Избери вид"
              className="h-11"
              options={lists.kinds.map((kind) => ({
                value: String(kind.id),
                label: kind.name,
              }))}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Номер на делото
            <Input
              name="regNumber"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={7}
              value={form.regNumber}
              onChange={(event) =>
                setForm((state) => ({
                  ...state,
                  regNumber: event.target.value.replace(/\D/g, ""),
                }))
              }
              placeholder="512"
              className="h-11"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Година
            <Input
              name="regYear"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={form.regYear}
              onChange={(event) =>
                setForm((state) => ({
                  ...state,
                  regYear: event.target.value.replace(/\D/g, ""),
                }))
              }
              className="h-11"
            />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <ActionSubmit className="h-10">Намери делото</ActionSubmit>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onPress={() => setOpen(false)}
            >
              Откажи
            </Button>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
