"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchSelect } from "@/components/ui/search-select";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import {
  loadEpepListsAction,
  previewEpepCaseAction,
  type EpepPreview,
} from "@/modules/epep/actions";

export type EpepQuery = {
  courtId: string;
  caseKindId: string;
  regNumber: string;
  regYear: string;
};
export type EpepFound = {
  preview: EpepPreview;
  query: EpepQuery;
  courtName: string;
  kindName: string;
};

type Lists = {
  courts: { id: number; name: string }[];
  kinds: { id: number; name: string }[];
};

export const bgDate = (value: string | null) =>
  value ? value.split("-").reverse().join(".") : "";

/** The case in ЕПЕП as the lawyer will recognise it: kind, number, court, judge. */
export function EpepFoundCard({ found }: { found: EpepFound }) {
  const { preview } = found;
  return (
    <div className="border-l-2 border-blue pl-3 text-sm">
      <p className="font-semibold">
        {preview.kind} № {preview.number}
      </p>
      <p>{preview.court}</p>
      <p className="text-muted-foreground">
        {[
          preview.judge ? `съдия-докладчик ${preview.judge}` : null,
          preview.panel,
          preview.formed ? `образувано ${bgDate(preview.formed)}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {preview.restricted ? (
        <p className="text-warn">
          Делото е с ограничен достъп: в справката може да липсват заседания и
          актове.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Court, kind, number and year of a case; "Намери делото" looks it up in ЕПЕП and hands the result to `onFound`.
 * Courts and kinds are typed into (the lists are long). Nothing is saved here.
 */
export function EpepFinder({
  proceedingId,
  onFound,
  onCancel,
  submitLabel = "Намери делото",
}: {
  proceedingId?: string;
  onFound: (found: EpepFound) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<EpepQuery>({
    courtId: "",
    caseKindId: "",
    regNumber: "",
    regYear: String(new Date().getFullYear()),
  });

  useEffect(() => {
    let alive = true;
    loadEpepListsAction().then((result) => {
      if (!alive) return;
      if (result.error || !result.courts || !result.kinds)
        setLoadError(result.error ?? "Списъкът не се зареди.");
      else setLists({ courts: result.courts, kinds: result.kinds });
    });
    return () => {
      alive = false;
    };
  }, []);

  if (loadError) return <p className="text-sm text-late">{loadError}</p>;
  if (!lists)
    return (
      <p className="text-sm text-muted-foreground">Зареждам съдилищата…</p>
    );
  return (
    <ActionForm
      action={async (data) => {
        const result = await previewEpepCaseAction(data);
        if (result.preview) {
          onFound({
            preview: result.preview,
            query: form,
            courtName:
              lists.courts.find((court) => String(court.id) === form.courtId)
                ?.name ?? "",
            kindName:
              lists.kinds.find((kind) => String(kind.id) === form.caseKindId)
                ?.name ?? "",
          });
        }
        return result;
      }}
      success="Делото е намерено"
      redirects
      className="grid gap-3 sm:grid-cols-2"
    >
      {proceedingId ? (
        <input type="hidden" name="proceedingId" value={proceedingId} />
      ) : null}
      <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
        Съд
        <SearchSelect
          name="courtId"
          aria-label="Съд"
          value={form.courtId}
          onChange={(courtId) => setForm((state) => ({ ...state, courtId }))}
          placeholder="Започни да пишеш: Пазарджик"
          options={lists.courts.map((court) => ({
            value: String(court.id),
            label: court.name,
          }))}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
        Вид дело
        <SearchSelect
          name="caseKindId"
          aria-label="Вид дело"
          value={form.caseKindId}
          onChange={(caseKindId) =>
            setForm((state) => ({ ...state, caseKindId }))
          }
          placeholder="Започни да пишеш: частно гражданско"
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
        <ActionSubmit className="h-10">{submitLabel}</ActionSubmit>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onPress={onCancel}
          >
            Откажи
          </Button>
        ) : null}
      </div>
    </ActionForm>
  );
}
