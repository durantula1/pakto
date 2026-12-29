"use client";

import {
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  useFilter,
} from "react-aria-components";

import { cn } from "@/lib/utils";

/** A text field that offers names already known; anything else typed is accepted too. */
export function SuggestInput({
  value,
  onChange,
  onPick,
  suggestions,
  placeholder,
  className,
  emptyText,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A known name was chosen from the list: usually the end of the editing. */
  onPick: (value: string) => void;
  suggestions: string[];
  placeholder?: string;
  className?: string;
  /** Under the field when nothing known matches, e.g. "Нов клиент". */
  emptyText: string;
  "aria-label": string;
}) {
  const { contains } = useFilter({ sensitivity: "base" });
  const shown = [...new Set(suggestions)]
    .filter((item) => contains(item, value.trim()))
    .slice(0, 8);
  return (
    <ComboBox
      aria-label={ariaLabel}
      items={shown.map((name) => ({ id: name, name }))}
      inputValue={value}
      onInputChange={onChange}
      selectedKey={null}
      onSelectionChange={(key) => {
        if (key != null) onPick(String(key));
      }}
      allowsCustomValue
      allowsEmptyCollection
      menuTrigger="focus"
      className="w-full"
    >
      <Input
        placeholder={placeholder}
        className={cn(
          "flex h-10 w-full border border-input bg-card px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm",
          className,
        )}
      />
      <Popover
        offset={4}
        className="z-50 w-(--trigger-width) min-w-48 overflow-hidden bg-popover text-popover-foreground shadow-[6px_6px_0_var(--ink)] ring-1 ring-foreground/10"
      >
        <ListBox
          className="max-h-60 overflow-y-auto p-1 outline-hidden"
          renderEmptyState={() => (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {emptyText}
            </p>
          )}
        >
          {(item: { id: string; name: string }) => (
            <ListBoxItem
              id={item.id}
              textValue={item.name}
              className="cursor-default truncate px-2 py-1.5 text-sm outline-hidden data-focused:bg-foreground/10"
            >
              {item.name}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
