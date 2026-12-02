"use client";

import { Lightbulb, Paperclip, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { useVertical } from "@/components/workspace/terms-provider";
import { cn } from "@/lib/utils";
import { createFeatureRequestAction } from "@/modules/feature-requests/actions";
import {
  featureRequestModules,
  moduleLabels,
} from "@/modules/feature-requests/labels";

/** A law firm picks among the parts it has, in its own words. */
const legalModules: (typeof featureRequestModules)[number][] = [
  "projects",
  "finance",
  "portal",
  "other",
];
const legalModuleLabels: Partial<
  Record<(typeof featureRequestModules)[number], string>
> = {
  projects: "Дела и календар",
  finance: "Хонорари",
};

/**
 * "Заяви функция": the same dialog behind every entry point (top bar, sidebar box, requests page,
 * dashboard card). `trigger` only changes how the button looks.
 */
export function NewRequestDialog({
  trigger = "primary",
  className,
}: {
  trigger?: "primary" | "header" | "icon" | "box";
  className?: string;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const legal = useVertical() === "legal";
  const shownModules = legal ? legalModules : featureRequestModules;
  return (
    <DialogTrigger>
      {trigger === "icon" ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Заяви функция"
          className={cn("size-9 border-blue bg-blue-tint text-blue", className)}
        >
          <Lightbulb className="size-4" />
        </Button>
      ) : trigger === "header" ? (
        <Button
          type="button"
          variant="outline"
          className={cn("h-9 gap-2", className)}
        >
          <Lightbulb className="size-4" /> Липсва ти функция?
        </Button>
      ) : (
        <Button
          type="button"
          className={cn(
            "h-10 gap-2",
            trigger === "box" && "h-9 w-full",
            className,
          )}
        >
          <Plus className="size-4" /> Заяви функция
        </Button>
      )}
      <Dialog className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Заяви функция</DialogTitle>
          <DialogDescription>
            Какво ти липсва в Pakto? Отговаряме до 3 работни дни, а одобрените
            идеи пускаме до месец.
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={createFeatureRequestAction}
          success="Заявката е изпратена"
          redirects
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
        >
          <Field>
            <FieldLabel htmlFor="feature-request-title">
              Какво ти липсва?
            </FieldLabel>
            <Input
              id="feature-request-title"
              name="title"
              required
              minLength={3}
              maxLength={120}
              autoFocus
              placeholder="Напр. „Шаблони за оферти по тип ремонт“"
              className="h-11 text-base sm:text-sm"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="feature-request-body">
              Как би ти помогнало?
            </FieldLabel>
            <Textarea
              id="feature-request-body"
              name="body"
              required
              minLength={10}
              maxLength={2000}
              placeholder="Опиши случай от работата си: какво правиш сега и какво искаш да става."
              className="min-h-28"
            />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">
              Къде в Pakto?
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {shownModules.map((module) => (
                <label
                  key={module}
                  className="cursor-pointer border border-ink px-2.5 py-1.5 text-sm select-none has-checked:bg-ink has-checked:text-paper has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                >
                  <input
                    type="radio"
                    name="module"
                    value={module}
                    required
                    defaultChecked={module === "other"}
                    className="sr-only"
                  />
                  {legal
                    ? (legalModuleLabels[module] ?? moduleLabels[module])
                    : moduleLabels[module]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex cursor-pointer items-center gap-2 border border-dashed border-ink px-3 py-3 text-sm text-muted-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <Paperclip className="size-4 shrink-0" />
            <span className="truncate">
              {fileName ?? "Добави снимка на екрана (по желание)"}
            </span>
            <input
              type="file"
              name="image"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) =>
                setFileName(event.target.files?.[0]?.name ?? null)
              }
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Целият екип ще вижда заявката.
          </p>
          <div className="flex justify-end gap-2">
            <DialogClose>Отказ</DialogClose>
            <ActionSubmit>Изпрати заявката</ActionSubmit>
          </div>
        </ActionForm>
      </Dialog>
    </DialogTrigger>
  );
}
