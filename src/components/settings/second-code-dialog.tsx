"use client";

import { useState, useTransition } from "react";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  confirmSecondCodeAction,
  disableSecondCodeAction,
  newBackupCodesAction,
  startSecondCodeAction,
  type SecondCodeSetup,
} from "@/modules/account/second-code-actions";

type Step = "password" | "scan" | "codes";

/** "Втори код при вход": password, then the picture for the phone, then the spare codes. */
export function SecondCodeDialog({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = useState(false);
  // What the dialog was opened for; `enabled` changes under it once the code is confirmed.
  const [mode, setMode] = useState<"on" | "off" | "codes">("on");
  const [step, setStep] = useState<Step>("password");
  const [setup, setSetup] = useState<SecondCodeSetup | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  function show(next: "on" | "off" | "codes") {
    setMode(next);
    setStep("password");
    setSetup(null);
    setValue("");
    setError(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startBusy(async () => {
      if (step === "scan") {
        const result = await confirmSecondCodeAction(value);
        if (result.error) return setError(result.error);
        setValue("");
        setStep("codes");
        return;
      }
      if (mode === "off") {
        const result = await disableSecondCodeAction(value);
        if (result.error) return setError(result.error);
        toast.success("Вторият код е изключен");
        setOpen(false);
        return;
      }
      if (mode === "codes") {
        const result = await newBackupCodesAction(value);
        if (!result.codes) return setError(result.error ?? "Не стана.");
        setSetup({ qr: "", secret: "", codes: result.codes });
        setStep("codes");
        return;
      }
      const result = await startSecondCodeAction(value);
      if (!result.setup) return setError(result.error ?? "Не стана.");
      setSetup(result.setup);
      setValue("");
      setStep("scan");
    });
  }

  const codesText = setup
    ? `Резервни кодове за Pakto. Всеки важи веднъж.\n\n${setup.codes.join("\n")}\n`
    : "";
  const title =
    step === "codes"
      ? "Запази резервните кодове"
      : step === "scan"
        ? "Сканирай с телефона"
        : mode === "off"
          ? "Да изключа ли втория код?"
          : mode === "codes"
            ? "Нови резервни кодове"
            : "Втори код при вход";
  const text =
    step === "codes"
      ? "С тях влизаш, ако телефонът ти го няма. Всеки важи веднъж. Няма да ги покажем пак."
      : step === "scan"
        ? "Отвори Google Authenticator, Microsoft Authenticator или друго приложение за кодове и сканирай картинката. После препиши 6-те цифри."
        : mode === "off"
          ? "След това за вход ще стига само паролата."
          : mode === "codes"
            ? "Старите кодове спират да важат."
            : "Трябва ти приложение за кодове на телефона, например Google Authenticator. Първо потвърди, че си ти.";

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {enabled ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="h-9"
            onPress={() => show("codes")}
          >
            Нови резервни кодове
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-9"
            onPress={() => show("off")}
          >
            Изключи
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-9"
          onPress={() => show("on")}
        >
          Включи
        </Button>
      )}
      <Dialog
        isOpen={open}
        // The codes are shown once: a tap outside must not lose them.
        isDismissable={step !== "codes"}
        onOpenChange={(next) => {
          if (step !== "codes") setOpen(next);
        }}
        showCloseButton={step !== "codes"}
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        {step === "codes" && setup ? (
          <div className="grid gap-4">
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 border border-ink p-4 font-mono text-sm">
              {setup.codes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 gap-2"
                onPress={() =>
                  void navigator.clipboard
                    .writeText(codesText)
                    .then(() => toast.success("Кодовете са копирани"))
                    .catch(() => toast.error("Не стана. Препиши ги."))
                }
              >
                <Copy className="size-4" /> Копирай
              </Button>
              <a
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(codesText)}`}
                download="pakto-rezervni-kodove.txt"
                className="inline-flex h-10 items-center gap-2 border border-ink px-3 text-sm font-medium hover:bg-muted"
              >
                <Download className="size-4" /> Изтегли
              </a>
            </div>
            <Button
              type="button"
              className="h-11"
              onPress={() => {
                setOpen(false);
                setSetup(null);
              }}
            >
              Запазих ги
            </Button>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            {step === "scan" && setup ? (
              <div className="grid gap-3">
                <div
                  role="img"
                  aria-label="Картинка за сканиране"
                  className="mx-auto size-48 border bg-white [&>svg]:size-full"
                  // Drawn on our server from the key alone; no text from a person goes into it.
                  dangerouslySetInnerHTML={{ __html: setup.qr }}
                />
                <p className="text-sm text-muted-foreground">
                  Не можеш да сканираш? Въведи този ключ в приложението:{" "}
                  <span className="font-mono break-all text-foreground select-all">
                    {setup.secret.match(/.{1,4}/g)?.join(" ")}
                  </span>
                </p>
              </div>
            ) : null}
            <Field>
              <FieldLabel htmlFor="second-code-value">
                {step === "scan" ? "6-те цифри от приложението" : "Парола"}
              </FieldLabel>
              <Input
                key={step}
                id="second-code-value"
                type={step === "scan" ? "text" : "password"}
                inputMode={step === "scan" ? "numeric" : undefined}
                autoComplete={
                  step === "scan" ? "one-time-code" : "current-password"
                }
                maxLength={step === "scan" ? 7 : 72}
                required
                autoFocus
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className={
                  step === "scan" ? "h-11 font-mono tracking-[0.2em]" : "h-11"
                }
              />
            </Field>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              className="h-11"
              isDisabled={busy || !value}
              variant={mode === "off" ? "destructive" : "default"}
            >
              {busy
                ? "Моля, изчакай…"
                : step === "scan"
                  ? "Включи втория код"
                  : mode === "off"
                    ? "Изключи"
                    : "Напред"}
            </Button>
          </form>
        )}
      </Dialog>
    </div>
  );
}
