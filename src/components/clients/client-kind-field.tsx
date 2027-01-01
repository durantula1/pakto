"use client";

import { useEffect, useRef, useState } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { FormSelect } from "@/components/ui/form-select";
import { clientKind, clientKindLabels } from "@/modules/clients/kind";

/**
 * „Вид“ of a law firm's client. Until someone chooses, it follows the name and ЕИК inputs of the form around
 * it and posts nothing, so a later ЕИК still counts.
 */
export function ClientKindField({
  id,
  name = "",
  eik = null,
  kind = null,
  className,
}: {
  id: string;
  name?: string;
  eik?: string | null;
  /** The saved choice. */
  kind?: string | null;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState(kind);
  const [typed, setTyped] = useState({ name, eik });

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const value = (field: string) => {
      const input = form.elements.namedItem(field);
      return input instanceof HTMLInputElement ? input.value.trim() : "";
    };
    const read = () => setTyped({ name: value("name"), eik: value("eik") });
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, []);

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>Вид</FieldLabel>
      <input ref={ref} type="hidden" name="kind" value={chosen ?? ""} />
      <FormSelect
        id={id}
        aria-label="Вид"
        value={clientKind({ kind: chosen, ...typed })}
        onChange={setChosen}
        options={[
          { value: "person", label: clientKindLabels.person },
          { value: "company", label: clientKindLabels.company },
        ]}
        className="h-11"
      />
    </Field>
  );
}
