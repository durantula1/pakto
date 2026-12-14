"use client";

import { useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { isValidEik, normalizeEik } from "@/lib/eik";
import { lookupCompanyAction } from "@/modules/registry/actions";
import { registryStatusLabels } from "@/modules/registry/labels";
import type { CompanyInfo } from "@/modules/registry/portal";

/** Sets an uncontrolled input of the same form, so the forms around stay as they are. */
function fill(
  form: HTMLFormElement | null,
  name: string,
  value: string | null,
) {
  const input = form?.elements.namedItem(name);
  if (
    !value ||
    !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)
  )
    return;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * "ЕИК" with "Попълни от регистъра": looks the company up and fills the form's name and address fields
 * (`fills` maps the company to input names). The firm then gets notices about the company's changes.
 */
export function EikField({
  id,
  name = "eik",
  defaultValue = "",
  fills,
  description = "По желание, за фирми. Попълва името и адреса, и следим фирмата в Търговския регистър.",
  className,
}: {
  id: string;
  name?: string;
  defaultValue?: string;
  fills: { name?: string; address?: string };
  description?: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [found, setFound] = useState<CompanyInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startLookup] = useTransition();
  const valid = isValidEik(value);

  function lookup() {
    setError(null);
    setFound(null);
    startLookup(async () => {
      const result = await lookupCompanyAction(normalizeEik(value));
      if (result.error || !result.company) {
        setError(result.error ?? "Справката не стана.");
        return;
      }
      const company = result.company;
      setFound(company);
      const form = ref.current?.form ?? null;
      if (fills.name) fill(form, fills.name, company.name);
      if (fills.address) fill(form, fills.address, company.seat);
    });
  }

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>ЕИК</FieldLabel>
      <div className="flex gap-2">
        <Input
          ref={ref}
          id={id}
          name={name}
          inputMode="numeric"
          maxLength={15}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setFound(null);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && valid) {
              event.preventDefault();
              lookup();
            }
          }}
          placeholder="9 или 13 цифри"
          aria-invalid={value.length >= 9 && !valid ? true : undefined}
          className="h-11 font-mono"
        />
        <Button
          type="button"
          variant="outline"
          isDisabled={!valid || pending}
          onPress={lookup}
          className="h-11 shrink-0 gap-2 px-3"
        >
          <Search className="size-4" />
          {pending ? "Търся…" : "Попълни"}
        </Button>
      </div>
      {error ? (
        <p className="text-sm text-late">{error}</p>
      ) : found ? (
        <p className="text-sm">
          <b>{found.name}</b>
          {found.status !== "active" && found.status !== "unknown" ? (
            <span className="ml-2 border border-late px-1.5 font-mono text-3xs text-late uppercase">
              {registryStatusLabels[found.status]}
            </span>
          ) : null}
          {found.managers.length ? (
            <span className="block text-muted-foreground">
              Управител: {found.managers.slice(0, 3).join(", ")}
            </span>
          ) : null}
          {found.source === "vies" ? (
            <span className="block text-xs text-muted-foreground">
              От регистъра по ДДС (VIES); Търговският регистър не отговори.
            </span>
          ) : null}
        </p>
      ) : value.length >= 9 && !valid ? (
        <p className="text-sm text-late">Провери цифрите на ЕИК.</p>
      ) : (
        <FieldDescription>{description}</FieldDescription>
      )}
    </Field>
  );
}
