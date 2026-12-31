"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import type { CaseKind } from "@/db/schema";
import { caseKindLabels, outsideCourtKinds } from "@/modules/cases/labels";

const NEW = "__new";
const baseKinds = (Object.keys(caseKindLabels) as CaseKind[]).filter(
  (kind) => kind !== "other",
);

/**
 * The kind of a case: the built-in kinds, the firm's own ("Друго" written once and kept) and
 * "Друг вид…" to write a new one. Posts `caseKind` and `customKind`; with `submitOnChange` a
 * chosen kind is saved at once, a new one with its button.
 */
export function CaseKindField({
  id,
  caseKind,
  customKind,
  customKinds,
  outside = false,
  submitOnChange,
  onChange,
  className,
}: {
  id?: string;
  caseKind: CaseKind;
  customKind?: string | null;
  customKinds: string[];
  /** A matter outside court: its own kinds first, and no court ones. */
  outside?: boolean;
  submitOnChange?: boolean;
  onChange?: (kind: CaseKind) => void;
  className?: string;
}) {
  const [selected, setSelected] = useState(
    caseKind === "other" ? `c:${customKind ?? ""}` : caseKind,
  );
  const [typed, setTyped] = useState("");
  const [sent, setSent] = useState(0);
  const hidden = useRef<HTMLInputElement>(null);
  const resetting = useRef(false);

  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const onReset = () => {
      resetting.current = true;
      setTimeout(() => (resetting.current = false));
    };
    form.addEventListener("reset", onReset, true);
    return () => form.removeEventListener("reset", onReset, true);
  }, []);

  const own = selected.startsWith("c:") ? selected.slice(2) : "";
  const offered = outside
    ? [...outsideCourtKinds, ...customKinds]
    : customKinds;
  const names = own && !offered.includes(own) ? [own, ...offered] : offered;
  // The kind a case already has stays in the list, also when it is a court one.
  const kinds = outside
    ? baseKinds.filter((value) => value === "advice" || value === caseKind)
    : baseKinds;
  const writing = selected === NEW;
  const kind: CaseKind =
    writing || selected.startsWith("c:") ? "other" : (selected as CaseKind);
  const name = writing ? typed : own;

  function saveTyped() {
    setSelected(`c:${typed.trim().replace(/\s+/g, " ")}`);
    setSent((count) => count + 1);
  }

  useEffect(() => {
    if (sent) hidden.current?.form?.requestSubmit();
  }, [sent]);

  return (
    <div className="grid gap-2">
      <input ref={hidden} type="hidden" name="caseKind" value={kind} />
      <input type="hidden" name="customKind" value={name} />
      <FormSelect
        id={id}
        aria-label="Вид"
        value={selected}
        className={className}
        onChange={(next) => {
          // React resets the form after its action and React Aria then reports the first value again: keep the kind.
          if (resetting.current || !next) return;
          setSelected(next);
          onChange?.(
            next === NEW || next.startsWith("c:")
              ? "other"
              : (next as CaseKind),
          );
          if (submitOnChange && next !== NEW) setSent((count) => count + 1);
        }}
        options={[
          ...(outside ? [] : kinds).map((value) => ({
            value,
            label: caseKindLabels[value],
          })),
          ...names.map((item) => ({ value: `c:${item}`, label: item })),
          ...(outside ? kinds : []).map((value) => ({
            value,
            label: caseKindLabels[value],
          })),
          { value: NEW, label: "Друг вид…" },
        ]}
      />
      {writing ? (
        <div className="flex gap-2">
          <Input
            aria-label="Име на вида дело"
            placeholder={outside ? "Напр. Общинско жилище" : "Напр. Данъчно"}
            maxLength={60}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && submitOnChange) {
                event.preventDefault();
                if (typed.trim().length >= 2) saveTyped();
              }
            }}
          />
          {submitOnChange ? (
            <Button
              type="button"
              variant="outline"
              isDisabled={typed.trim().length < 2}
              onPress={saveTyped}
            >
              Запази
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
