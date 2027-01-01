"use client";

import { useEffect, useRef, useState } from "react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type FormSelectOption = { value: string; label: string };

/**
 * The app's select (React Aria) for a plain list of options, in a form or controlled. With `name`
 * it posts its value through a hidden input; `submitOnChange` sends the form when the value changes.
 */
export function FormSelect({
  id,
  name,
  options,
  defaultValue,
  value,
  onChange,
  submitOnChange,
  placeholder,
  className,
  isDisabled,
  wrapOptions,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  options: FormSelectOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  submitOnChange?: boolean;
  placeholder?: string;
  className?: string;
  isDisabled?: boolean;
  /** Long options take as many lines as they need instead of being cut at the width of the field. */
  wrapOptions?: boolean;
  "aria-label"?: string;
}) {
  const [own, setOwn] = useState(defaultValue ?? "");
  const current = value ?? own;
  const input = useRef<HTMLInputElement>(null);
  const [submitted, setSubmitted] = useState(0);

  // Sent after the render, when the hidden input already holds the new value.
  useEffect(() => {
    if (submitted) input.current?.form?.requestSubmit();
  }, [submitted]);

  // React resets a form after its action, and React Aria then puts the select back to its first value.
  // A select that saves on change keeps the value it just saved instead.
  const resetting = useRef(false);
  useEffect(() => {
    const form = submitOnChange ? input.current?.form : null;
    if (!form) return;
    const onReset = () => {
      resetting.current = true;
      setTimeout(() => (resetting.current = false));
    };
    form.addEventListener("reset", onReset, true);
    return () => form.removeEventListener("reset", onReset, true);
  }, [submitOnChange]);

  return (
    <>
      {name ? (
        <input ref={input} type="hidden" name={name} value={current} />
      ) : null}
      <Select
        aria-label={ariaLabel}
        selectedKey={current || null}
        placeholder={placeholder}
        isDisabled={isDisabled}
        className="w-full min-w-0"
        onSelectionChange={(key) => {
          if (resetting.current) return;
          const next = key == null ? "" : String(key);
          setOwn(next);
          onChange?.(next);
          if (submitOnChange) setSubmitted((count) => count + 1);
        }}
      >
        <SelectTrigger id={id} className={cn("h-10 w-full", className)}>
          <SelectValue className="min-w-0" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                id={option.value}
                className={cn(
                  wrapOptions &&
                    "py-2 [&>span:first-child]:min-w-0 [&>span:first-child]:shrink [&>span:first-child]:whitespace-normal",
                )}
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </>
  );
}
