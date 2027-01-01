"use client";

import {
  startTransition,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useFormStatus } from "react-dom";
import { OverlayTriggerStateContext } from "react-aria-components";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { invalidMessage } from "@/components/ui/field";
import { useKeepFormValues } from "@/lib/use-keep-form-values";

export function ActionForm({
  action,
  success,
  children,
  className,
  redirects = false,
  onSuccess,
}: {
  action: (formData: FormData) => Promise<unknown>;
  success: string;
  /** Runs after a successful action, e.g. to close the dialog around the form. */
  onSuccess?: () => void;
  children: React.ReactNode;
  className?: string;
  redirects?: boolean;
}) {
  // One object per failure, so the typed values come back once per failed submit and not on every render.
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [failure, setFailure] = useState<{ error: string } | null>(null);
  const error = failure?.error ?? null;
  const setError = (message: string | null) =>
    setFailure(message ? { error: message } : null);
  const formRef = useKeepFormValues(failure);
  // Set inside the form's transition, so it commits together with the refreshed page: the toast and
  // the closing dialog appear when the new row is already on screen, not seconds before it.
  const [succeeded, setSucceeded] = useState(0);
  // Set when the form sits inside a DialogTrigger, so a success closes that dialog.
  const overlay = useContext(OverlayTriggerStateContext);

  async function submit(formData: FormData) {
    setError(null);
    try {
      const result = await action(formData);
      // Expected failures come back as `{ error }`: production builds hide thrown messages.
      // Shown next to the submit button only: a toast on top of it doubled every failure.
      if (
        result &&
        typeof result === "object" &&
        "error" in result &&
        typeof result.error === "string"
      ) {
        setError(result.error);
        return;
      }
      unfinished.current = true;
      startTransition(() => setSucceeded((count) => count + 1));
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes("NEXT_REDIRECT"))
        throw cause;
      const message =
        cause instanceof Error
          ? cause.message
          : "Действието не беше завършено. Опитай отново.";
      setError(message);
    }
  }

  // Often the success removes this very form: a deleted row, or a page re-keyed on the new status.
  // Its effect never runs then, so the unmount finishes the job instead. Without this the action went
  // through with no message at all.
  const unfinished = useRef(false);
  const finish = useRef<() => void>(() => {});
  useEffect(() => {
    finish.current = () => {
      if (!unfinished.current) return;
      unfinished.current = false;
      if (!redirects) toast.success(success);
      onSuccess?.();
      overlay?.close();
    };
  });
  useEffect(() => {
    if (succeeded) finish.current();
  }, [succeeded]);
  useEffect(() => () => finish.current(), []);

  // The save button of a long form stays in sight while its end, where the reason is, may not be.
  useEffect(() => {
    if (failure) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [failure]);

  // Required and malformed fields are caught here, before the round trip: each `Field` shows its own
  // message and the first visible one gets the focus. A control outside a `Field` (an inline textarea)
  // gets the red border and its message next to the button. Hidden controls never block (the server still checks).
  function check(event: React.FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    if (form.checkValidity()) return;
    const invalid = [
      ...form.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >(":is(input, textarea, select):invalid"),
    ].filter((control) => control.getClientRects().length > 0);
    if (!invalid.length) return;
    event.preventDefault();
    const loose = invalid.filter(
      (control) => !control.closest("[data-slot=field]"),
    );
    for (const control of loose) control.setAttribute("aria-invalid", "true");
    setError(loose[0] ? invalidMessage(loose[0]) : null);
    invalid[0]!.focus({ preventScroll: true });
    invalid[0]!.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  // Typing a valid value clears the red border of a control outside a `Field` (a `Field` clears its own).
  function clearInvalid(event: React.FormEvent<HTMLFormElement>) {
    const control = event.target as HTMLInputElement;
    if (
      control.validity?.valid &&
      control.getAttribute("aria-invalid") === "true" &&
      !control.closest("[data-slot=field]")
    ) {
      control.removeAttribute("aria-invalid");
      setError(null);
    }
  }

  return (
    <form
      noValidate
      ref={formRef}
      action={submit}
      onSubmit={check}
      onInput={clearInvalid}
      className={className}
    >
      {children}
      {error ? (
        <p ref={errorRef} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * The save button of a form in a side panel: stays at the bottom of the panel, so a long form is saved
 * without scrolling to its end. Outside a panel it is a plain button. The panel's body has `px-6`.
 */
export function PanelSubmit({ children }: { children: React.ReactNode }) {
  return (
    <div data-sheet-submit="" className="grid in-data-[slot=sheet]:sticky in-data-[slot=sheet]:bottom-[env(safe-area-inset-bottom)] in-data-[slot=sheet]:z-10 in-data-[slot=sheet]:shadow-[0_env(safe-area-inset-bottom)_0_var(--popover)] in-data-[slot=sheet]:-mx-6 in-data-[slot=sheet]:border-t in-data-[slot=sheet]:bg-popover in-data-[slot=sheet]:px-6 in-data-[slot=sheet]:py-3">
      <ActionSubmit className="h-11">{children}</ActionSubmit>
    </div>
  );
}

export function ActionSubmit({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: "default" | "outline" | "destructive";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      className={className}
      isDisabled={pending}
    >
      {pending ? "Моля, изчакай…" : children}
    </Button>
  );
}
