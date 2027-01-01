"use client";

import { useState } from "react";
import { parseDate } from "@internationalized/date";
import { CalendarIcon } from "lucide-react";
import { I18nProvider } from "react-aria-components";

import { Button } from "@/components/ui/button";
import { RangeCalendar } from "@/components/ui/calendar";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type Period = { from: string; to: string };

const day = (value: string) => value.split("-").reverse().join(".");

/** A period to filter by: ready choices on the left, any two dates from the calendar. */
export function PeriodFilter({
  value,
  presets,
  onChange,
  allLabel,
  className,
}: {
  /** Null: no period, only where `allLabel` offers it. */
  value: Period | null;
  presets: (Period & { label: string })[];
  onChange: (period: Period | null) => void;
  /** Adds the choice of no period, under this name. */
  allLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const choose = (period: Period | null) => {
    setOpen(false);
    onChange(period);
  };
  return (
    <PopoverTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        variant="outline"
        aria-label="Период"
        className={cn("justify-start font-normal tabular-nums", className)}
      >
        <CalendarIcon
          data-icon="inline-start"
          className="text-muted-foreground"
        />
        {value ? `${day(value.from)} – ${day(value.to)}` : allLabel}
      </Button>
      <Popover
        placement="bottom start"
        className="w-auto flex-row gap-0 p-0 max-sm:flex-col"
      >
        <div className="flex flex-col gap-0.5 border-r p-2 max-sm:flex-row max-sm:flex-wrap max-sm:border-r-0 max-sm:border-b">
          {allLabel ? (
            <Button
              variant={value ? "ghost" : "secondary"}
              size="sm"
              className="justify-start"
              onPress={() => choose(null)}
            >
              {allLabel}
            </Button>
          ) : null}
          {presets.map((preset) => (
            <Button
              key={preset.label}
              variant={
                preset.from === value?.from && preset.to === value.to
                  ? "secondary"
                  : "ghost"
              }
              size="sm"
              className="justify-start"
              onPress={() => choose({ from: preset.from, to: preset.to })}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <I18nProvider locale="bg-BG">
          <RangeCalendar
            aria-label="Период"
            value={
              value
                ? { start: parseDate(value.from), end: parseDate(value.to) }
                : null
            }
            onChange={(range) => {
              if (range)
                choose({
                  from: range.start.toString(),
                  to: range.end.toString(),
                });
            }}
          />
        </I18nProvider>
      </Popover>
    </PopoverTrigger>
  );
}
