"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import {
  Button,
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  useFilter,
} from "react-aria-components";

import { cn } from "@/lib/utils";

export type SearchSelectOption = { value: string; label: string };

/**
 * A select you can type into: the list narrows to what contains the typed letters (for long lists such as
 * the courts). Posts the chosen value through a hidden input when `name` is set.
 */
export function SearchSelect({
  name,
  id,
  options,
  value,
  onChange,
  placeholder,
  className,
  "aria-label": ariaLabel,
}: {
  name?: string;
  id?: string;
  options: SearchSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const { contains } = useFilter({ sensitivity: "base" });
  const label = options.find((option) => option.value === value)?.label ?? "";
  const [input, setInput] = useState(label);
  const shown =
    input === label
      ? options
      : // "районен хас" finds "Районен съд - Хасково": every typed word, in any order.
        options.filter((option) =>
          input
            .split(/\s+/)
            .filter(Boolean)
            .every((word) => contains(option.label, word)),
        );
  return (
    <>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <ComboBox
        aria-label={ariaLabel}
        items={shown.map((option) => ({
          id: option.value,
          name: option.label,
        }))}
        inputValue={input}
        onInputChange={setInput}
        selectedKey={value || null}
        onSelectionChange={(key) => {
          const next = key == null ? "" : String(key);
          onChange(next);
          setInput(
            options.find((option) => option.value === next)?.label ?? "",
          );
        }}
        onBlur={() => setInput(label)}
        menuTrigger="focus"
        allowsEmptyCollection
        className={cn("w-full", className)}
      >
        <div className="relative">
          <Input
            id={id}
            placeholder={placeholder}
            className="flex h-11 w-full border border-input bg-transparent pr-9 pl-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <Button className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground">
            <ChevronDownIcon className="size-4" />
          </Button>
        </div>
        <Popover
          offset={4}
          className="z-50 w-(--trigger-width) min-w-48 overflow-hidden bg-popover text-popover-foreground shadow-[6px_6px_0_var(--ink)] ring-1 ring-foreground/10"
        >
          <ListBox
            className="max-h-72 overflow-y-auto p-1 outline-hidden"
            renderEmptyState={() => (
              <p className="px-2 py-3 text-sm text-muted-foreground">
                Няма намерени.
              </p>
            )}
          >
            {(item: { id: string; name: string }) => (
              <ListBoxItem
                id={item.id}
                textValue={item.name}
                className="cursor-default truncate px-2 py-1.5 text-sm outline-hidden data-focused:bg-foreground/10 data-selected:font-medium"
              >
                {item.name}
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
    </>
  );
}
