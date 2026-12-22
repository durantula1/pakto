"use client";

import { useEffect, useRef, useState } from "react";
import {
  parseDate,
  parseTime,
  today,
  type DateValue,
} from "@internationalized/date";
import { CalendarIcon } from "lucide-react";
import {
  DateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Group,
  I18nProvider,
  TimeField as AriaTimeField,
} from "react-aria-components";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** "today" is the Bulgarian day, as the server checks it. */
function bound(value: string | undefined) {
  if (!value) return undefined;
  return value === "today" ? today("Europe/Sofia") : parseDate(value);
}

const parse = (value: string) => (value ? parseDate(value) : null);
/** While the year is being typed ("2", "20", "202") the date is not the one meant yet. */
const isoOf = (date: DateValue | null) =>
  date && date.year >= 1900 ? date.toString() : "";

/**
 * React resets a form after its action, and React Aria then puts the field back to its first value: a
 * failed save would show the old date while the form still holds the typed one. Changes made during a
 * reset are not the person's, so they are ignored.
 */
function useFormResetting() {
  const resetting = useRef(false);
  useEffect(() => {
    const mark = () => {
      resetting.current = true;
      window.setTimeout(() => {
        resetting.current = false;
      }, 0);
    };
    document.addEventListener("reset", mark, true);
    return () => document.removeEventListener("reset", mark, true);
  }, []);
  return resetting;
}

const boxClassName =
  "flex h-8 w-full min-w-0 items-center border border-input bg-card text-base transition-colors data-focus-within:border-ring data-focus-within:ring-3 data-focus-within:ring-ring/50 md:text-sm";
const segmentClassName =
  "px-0.5 tabular-nums outline-none data-focused:bg-blue data-focused:text-white data-placeholder:text-muted-foreground data-placeholder:data-focused:text-white data-[type=literal]:px-0";

/**
 * A date that can be typed (дд.мм.гггг) or picked from the calendar. Always in Bulgarian order: a
 * native date input follows the language of the browser and shows мм/дд/гггг in an English one.
 */
export function DatePicker({
  name,
  id,
  value,
  defaultValue = "",
  onChange,
  required,
  min,
  max,
  className,
  "aria-label": ariaLabel,
}: {
  name?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  /** Gets an ISO date, or an empty string while the date is not complete. */
  onChange?: (value: string) => void;
  required?: boolean;
  /** Earliest day that can be picked: an ISO date or "today". Earlier days are greyed out. */
  min?: string;
  /** Latest day that can be picked: an ISO date or "today". */
  max?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [typed, setTyped] = useState<DateValue | null>(() =>
    parse(value ?? defaultValue),
  );
  // What was typed here stays on screen while it is incomplete; a value set from outside replaces it.
  const shown =
    value === undefined || value === isoOf(typed) ? typed : parse(value);
  const current = isoOf(shown);

  const resetting = useFormResetting();
  function commit(next: DateValue | null) {
    if (resetting.current) return;
    setTyped(next);
    onChange?.(isoOf(next));
  }

  return (
    <I18nProvider locale="bg-BG">
      {name ? (
        <input type="hidden" name={name} value={current} required={required} />
      ) : null}
      <AriaDatePicker
        id={id}
        aria-label={ariaLabel ?? "Дата"}
        value={shown}
        onChange={commit}
        minValue={bound(min)}
        maxValue={bound(max)}
        isRequired={required}
        shouldForceLeadingZeros
        className="w-full min-w-0"
      >
        <Group className={cn(boxClassName, className)}>
          <DateInput className="flex min-w-0 flex-1 items-center pl-2">
            {(segment) =>
              // Bulgarian puts "г." after the year; the box is narrow and the order is clear without it.
              segment.type === "literal" && segment.text.includes("г") ? (
                <></>
              ) : (
                <DateSegment segment={segment} className={segmentClassName} />
              )
            }
          </DateInput>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Отвори календара"
            className="h-full w-9 shrink-0"
          >
            <CalendarIcon />
          </Button>
        </Group>
        <Popover className="w-auto p-0">
          <Calendar />
        </Popover>
      </AriaDatePicker>
    </I18nProvider>
  );
}

/** Hours and minutes in the 24-hour clock, whatever the language of the browser. Posts "HH:MM" or nothing. */
export function TimePicker({
  name,
  id,
  defaultValue,
  className,
  "aria-label": ariaLabel,
}: {
  name: string;
  id?: string;
  defaultValue?: string;
  className?: string;
  "aria-label": string;
}) {
  const [current, setCurrent] = useState(defaultValue ?? "");
  const resetting = useFormResetting();
  return (
    <I18nProvider locale="bg-BG">
      <input type="hidden" name={name} value={current} />
      <AriaTimeField
        id={id}
        aria-label={ariaLabel}
        value={current ? parseTime(current) : null}
        onChange={(next) => {
          if (!resetting.current)
            setCurrent(next ? next.toString().slice(0, 5) : "");
        }}
        hourCycle={24}
        shouldForceLeadingZeros
        className="w-full min-w-0"
      >
        <DateInput className={cn(boxClassName, "px-2", className)}>
          {(segment) => (
            <DateSegment segment={segment} className={segmentClassName} />
          )}
        </DateInput>
      </AriaTimeField>
    </I18nProvider>
  );
}
