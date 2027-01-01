"use client";

import { useActionState, useEffect, useRef, useState } from "react";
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
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { createFeedAction, revokeFeedAction } from "@/modules/calendar/actions";

type Target = "google" | "apple" | "outlook";

const targets: { id: Target; label: string; hint: string }[] = [
  {
    id: "google",
    label: "Google Календар",
    hint: "Отваря Google Календар и пита дали да го добави.",
  },
  {
    id: "apple",
    label: "Apple Календар",
    hint: "На iPhone и Mac отваря приложението Календар.",
  },
  { id: "outlook", label: "Outlook", hint: "Отваря Outlook в браузъра." },
];

/** Where each calendar adds a calendar from a web address in one step. */
function connectLink(target: Target, url: string) {
  const webcal = url.replace(/^https?:/, "webcal:");
  if (target === "apple") return webcal;
  if (target === "google")
    return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  return `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent("Pakto")}`;
}

/**
 * "Свържи с календар": Google, Apple or Outlook shows Pakto's events. One click makes a private
 * address and opens that calendar's "add" screen with it. The calendar reads the events about once
 * an hour; they are changed here, in Pakto.
 */
export function FeedPanel({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createFeedAction, {});
  const [target, setTarget] = useState<Target>("google");
  const [copied, setCopied] = useState(false);
  const opened = useRef<string | null>(null);

  // A new address opens the chosen calendar once; the link below stays for a blocked pop-up.
  useEffect(() => {
    if (!state.url || opened.current === state.url) return;
    opened.current = state.url;
    const link = connectLink(target, state.url);
    if (target === "apple") window.location.href = link;
    else window.open(link, "_blank", "noopener");
  }, [state.url, target]);

  const connected = active || Boolean(state.url);
  return (
    <SheetTrigger isOpen={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" className="min-h-10 gap-2 px-4">
        <CalendarSync className="size-4" />
        {connected ? "Календарът е свързан" : "Свържи с календар"}
      </Button>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="text-lg font-semibold">
            Свържи с твоя календар
          </SheetTitle>
          <SheetDescription>
            Заседанията, сроковете и срещите се появяват в календара на телефона
            ти. Обновяват се на около час, а се променят тук, в Pakto.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 px-6 pb-8 text-sm">
          <form action={action} className="grid gap-2">
            {targets.map((item) => (
              <button
                key={item.id}
                type="submit"
                disabled={pending}
                onClick={() => setTarget(item.id)}
                className="grid gap-0.5 border border-ink bg-card px-4 py-3 text-left transition hover:bg-ink hover:text-paper disabled:opacity-60"
              >
                <span className="font-semibold">
                  {pending && target === item.id
                    ? "Свързване…"
                    : `Свържи с ${item.label}`}
                </span>
                <span className="text-xs opacity-70">{item.hint}</span>
              </button>
            ))}
            {active && !state.url ? (
              <p className="text-muted-foreground">
                Вече има свързан календар. Ново свързване спира старата връзка.
              </p>
            ) : null}
            {state.error ? (
              <p role="alert" className="text-destructive">
                {state.error}
              </p>
            ) : null}
          </form>

          {state.url ? (
            <div className="grid gap-2 border-t pt-4">
              <p className="font-medium">
                Ако {targets.find((item) => item.id === target)?.label} не се
                отвори,{" "}
                <a
                  href={connectLink(target, state.url)}
                  target={target === "apple" ? undefined : "_blank"}
                  rel="noopener"
                  className="text-blue underline"
                >
                  натисни тук
                </a>
                .
              </p>
              <p className="text-muted-foreground">
                Или добави адреса на ръка. Пази го като парола: който го има,
                вижда събитията ти.
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={state.url}
                  aria-label="Адрес на календара"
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
            </div>
          ) : null}

          {active && !state.url ? (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline">
                  Изключи календара
                </Button>
              }
              title="Да изключа ли календара?"
              description="Телефонът ти спира да получава събитията от Pakto."
              confirmLabel="Изключи"
              action={revokeFeedAction}
              fields={{}}
              success="Календарът е изключен"
            />
          ) : null}
        </div>
      </SheetContent>
    </SheetTrigger>
  );
}
