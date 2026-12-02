"use client";

import { useActionState, useState } from "react";
import { CalendarSync, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { createFeedAction, revokeFeedAction } from "@/modules/calendar/actions";

/**
 * One-way subscription: Google, Apple or Outlook calendar reads Pakto's events from a private address
 * about once an hour. Changes are made in Pakto; the phone calendar only shows them.
 */
export function FeedPanel({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createFeedAction, {});
  const [copied, setCopied] = useState(false);
  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" className="min-h-10 gap-2 px-4">
        <CalendarSync className="size-4" /> Абонамент
      </Button>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="text-lg font-semibold">
            Pakto в календара на телефона
          </SheetTitle>
          <SheetDescription>
            Събитията от Pakto се показват в Google, Apple или Outlook календар.
            Обновяват се на около час. Променяш ги тук, в Pakto.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 px-6 pb-8 text-sm">
          {state.url ? (
            <div className="grid gap-2">
              <p className="font-medium">Твоят личен адрес</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={state.url}
                  className="h-10 min-w-0 flex-1 border bg-muted px-2 font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-1.5"
                  onPress={() => {
                    void navigator.clipboard.writeText(state.url!);
                    setCopied(true);
                  }}
                >
                  <Copy className="size-4" />
                  {copied ? "Копиран" : "Копирай"}
                </Button>
              </div>
              <p className="text-muted-foreground">
                Пази го като парола: който го има, вижда събитията ти. Показва
                се само сега.
              </p>
              <a
                href={state.url.replace(/^https?:/, "webcal:")}
                className="inline-flex h-10 items-center justify-center bg-primary px-4 font-semibold text-primary-foreground"
              >
                Отвори в Apple календар
              </a>
            </div>
          ) : (
            <form action={action} className="grid gap-2">
              <p>
                {active
                  ? "Имаш активен абонамент. Нов адрес спира стария."
                  : "Създай личен адрес и го добави в календара си."}
              </p>
              <Button type="submit" isDisabled={pending} className="h-11">
                {active ? "Нов адрес" : "Създай адрес"}
              </Button>
              {state.error ? (
                <p role="alert" className="text-destructive">
                  {state.error}
                </p>
              ) : null}
            </form>
          )}
          <ol className="grid list-decimal gap-2 border-t pl-5 pt-4">
            <li>
              <b>Google календар</b> (от компютър): „Други календари“ → „+“ →
              „От URL адрес“ → постави адреса.
            </li>
            <li>
              <b>iPhone</b>: „Отвори в Apple календар“ или Настройки → Календар
              → Акаунти → Добави → Друг → Абонаментен календар.
            </li>
            <li>
              <b>Outlook</b>: „Добавяне на календар“ → „Абониране от уеб“.
            </li>
          </ol>
          {active && !state.url ? (
            <ActionForm action={revokeFeedAction} success="Абонаментът е спрян">
              <ActionSubmit variant="outline">Спри абонамента</ActionSubmit>
            </ActionForm>
          ) : null}
        </div>
      </SheetContent>
    </SheetTrigger>
  );
}
