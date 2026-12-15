"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchSelect } from "@/components/ui/search-select";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import {
  loadEpepListsAction,
  previewEpepCaseAction,
  watchEpepFilingAction,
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
 * Courts and kinds are typed into (the lists are long). Nothing is saved here, except in the
 * "Още няма номер" mode (`onWatching`), which saves the incoming number of a filed claim and waits for its case.
 */
export function EpepFinder({
  proceedingId,
  onFound,
  onCancel,
  onWatching,
  submitLabel = "Намери делото",
}: {
  proceedingId?: string;
  onFound: (found: EpepFound) => void;
  onCancel?: () => void;
  onWatching?: () => void;
  submitLabel?: string;
}) {
  const [filing, setFiling] = useState(false);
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
        const result = filing
          ? await watchEpepFilingAction(data)
          : await previewEpepCaseAction(data);
        if ("watching" in result && result.watching) {
          onWatching?.();
          return result;
        }
        if (result.preview) {
          const [regNumber = "", regYear = ""] =
            result.preview.number.split("/");
          onFound({
            preview: result.preview,
            query: filing
              ? {
                  ...form,
                  regNumber,
                  regYear,
                  caseKindId:
                    "kindId" in result && result.kindId
                      ? String(result.kindId)
                      : form.caseKindId,
                }
              : form,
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
      success={
        filing ? "Ще следим кога ще бъде образувано" : "Делото е намерено"
      }
      redirects
      className="grid gap-3 sm:grid-cols-2"
    >
      {proceedingId ? (
        <input type="hidden" name="proceedingId" value={proceedingId} />
      ) : null}
      {onWatching ? (
        <div
          className="flex gap-0 sm:col-span-2"
          role="group"
          aria-label="Как да търсим"
        >
          {[
            { value: false, label: "Има номер на дело" },
            { value: true, label: "Още няма номер" },
          ].map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={filing === option.value}
              onClick={() => setFiling(option.value)}
              className={`h-9 border border-ink px-3 text-sm first:border-r-0 ${filing === option.value ? "bg-ink text-paper" : "bg-transparent"}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      {filing ? (
        <p className="text-sm text-muted-foreground sm:col-span-2">
          Въведи входящия номер на исковата молба или жалбата от съда. Ще
          проверяваме в ЕПЕП два пъти на ден и ще свържем делото, щом бъде
          образувано.
        </p>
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
        <span>
          Вид дело
          {filing ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              · по желание, съдът го определя
            </span>
          ) : null}
        </span>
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
        {filing ? "Входящ номер" : "Номер на делото"}
        <Input
          name={filing ? "docNumber" : "regNumber"}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={filing ? 8 : 7}
          value={form.regNumber}
          onChange={(event) =>
            setForm((state) => ({
              ...state,
              regNumber: event.target.value.replace(/\D/g, ""),
            }))
          }
          placeholder={filing ? "24518" : "512"}
          className="h-11"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        {filing ? "Година на подаване" : "Година"}
        <Input
          name={filing ? "docYear" : "regYear"}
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
        <ActionSubmit className="h-10">
          {filing ? "Следи за образуване" : submitLabel}
        </ActionSubmit>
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
