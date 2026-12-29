"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { authInputClass } from "@/components/auth/auth-heading";
import { SignupWords } from "@/components/onboarding/signup-profile";
import { LEGAL_DOCUMENTS } from "@/lib/legal";
import { cn } from "@/lib/utils";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
import { googleSignInAction, resendConfirmationAction, secondCodeAction, signInAction, signUpAction } from "@/modules/auth/actions";

export function AuthForm({ mode, next, defaultEmail, google, invited }: { mode: "sign-in" | "sign-up"; next?: string; /** The address a team invitation was sent to. */ defaultEmail?: string; /** Google keys are configured on the server. */ google?: boolean; /** Signing up from a team invitation: there is no onboarding later, so the name is asked here. */ invited?: boolean }) {
  const action = mode === "sign-in" ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState(action, {});
  const signUp = mode === "sign-up";
  const [showPassword, setShowPassword] = useState(false);
  // A failed sign-in or sign-up keeps the name, email and the terms tick; only the password is typed again.
  const formRef = useKeepFormValues(state);
  const withNext = (path: string) => `${path}${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  // After sign-up the form has done its job: one panel with the next steps, so nothing can be sent twice.
  if (state.signedUp) return <div className="space-y-4">
    <div role="status" className="rounded-xl bg-ok-tint px-4 py-3.5 text-sm text-ok">
      <p className="font-semibold">Провери имейла си</p>
      <p className="mt-1">{state.message}</p>
      {state.unconfirmedEmail ? <p className="mt-1 break-all font-medium">{state.unconfirmedEmail}</p> : null}
    </div>
    {state.unconfirmedEmail ? <ResendConfirmation email={state.unconfirmedEmail} next={next} /> : null}
    <p className="text-center text-sm text-muted-foreground">Вече имаш профил? <Link className="font-semibold text-foreground underline underline-offset-4" href={withNext("/sign-in")}>Влез</Link> · <Link className="font-semibold text-foreground underline underline-offset-4" href="/forgot-password">Забравена парола?</Link></p>
  </div>;
  if (state.secondCode) return <SecondCodeForm next={next} />;
  return <>
    {google ? <GoogleSignIn next={next} signUp={signUp} /> : null}
    <form ref={formRef} noValidate action={formAction} onSubmit={(event) => {
      // Large screens hide the name (onboarding asks for it): a disabled field is not sent, so it is not checked either.
      const name = event.currentTarget.elements.namedItem("displayName");
      if (name instanceof HTMLInputElement) name.disabled = name.offsetParent === null;
    }} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {signUp && <label className={cn("block text-sm font-medium text-muted-foreground transition-colors focus-within:text-foreground", !invited && "lg:hidden")}>Име<input name="displayName" required autoComplete="name" className={authInputClass} /></label>}
      <label className="block text-sm font-medium text-muted-foreground transition-colors focus-within:text-foreground">Имейл<input name="email" type="email" required autoComplete="email" defaultValue={defaultEmail} className={authInputClass} /></label>
      <label className="block text-sm font-medium text-muted-foreground transition-colors focus-within:text-foreground"><span className="flex items-baseline justify-between">Парола{mode === "sign-in" && <Link href="/forgot-password" className="text-xs font-medium text-muted-foreground hover:text-foreground">Забравена?</Link>}</span>
        <span className="relative mt-1.5 block">
          <input name="password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} className={cn(authInputClass, "mt-0 pr-11")} />
          <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Скрий паролата" : "Покажи паролата"} aria-pressed={showPassword} className="absolute inset-y-0 right-0 grid w-9 place-items-center justify-items-end text-muted-foreground hover:text-foreground">
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </span>
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{state.error}</p>}
      <button disabled={pending} className={cn("inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60", signUp && "lg:h-13 lg:text-base")}>{pending && <LoaderCircle className="size-4 animate-spin" />}{!signUp ? "Влез" : invited ? "Създай профил" : <SignupWords phone="Създай профил" general="Създай безплатен профил" legal="Създайте безплатен профил" />}</button>
      {signUp && !invited ? <p className="hidden text-balance text-center font-semibold lg:block">Безплатно, докато сме в бета. Без банкова карта.</p> : null}
      <p className="text-center text-xs leading-relaxed text-muted-foreground">{signUp ? <SignupWords phone="Продължавайки, приемаш" general="Продължавайки, приемаш" legal="Продължавайки, приемате" /> : "Продължавайки, приемаш"} <Link href={LEGAL_DOCUMENTS.terms.href} target="_blank" className="underline underline-offset-4 hover:text-foreground">Условията</Link> и <Link href={LEGAL_DOCUMENTS.privacy.href} target="_blank" className="underline underline-offset-4 hover:text-foreground">Политиката за поверителност</Link>.</p>
    </form>
    {state.unconfirmedEmail ? <div className="mt-4"><ResendConfirmation key={state.unconfirmedEmail} email={state.unconfirmedEmail} next={next} /></div> : null}
  </>;
}

/** After the right password, for an account with "Втори код при вход". */
function SecondCodeForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(secondCodeAction, {});
  const [backup, setBackup] = useState(false);
  return <form noValidate action={formAction} className="space-y-4">
    {next ? <input type="hidden" name="next" value={next} /> : null}
    <div>
      <p className="font-semibold">{backup ? "Въведи резервен код" : "Въведи кода от телефона"}</p>
      <p className="mt-1 text-sm text-muted-foreground">{backup ? "Един от кодовете, които запази, когато включи втория код. Всеки важи веднъж." : "Отвори приложението за кодове и препиши 6-те цифри за Pakto."}</p>
    </div>
    <label className="block text-sm font-medium text-muted-foreground transition-colors focus-within:text-foreground">{backup ? "Резервен код" : "Код"}
      <input key={String(backup)} name="code" required autoFocus autoComplete="one-time-code" inputMode={backup ? "text" : "numeric"} maxLength={backup ? 20 : 7} autoCapitalize="none" spellCheck={false} className={cn(authInputClass, "font-mono tracking-[0.2em]")} />
    </label>
    <label className="flex min-h-9 items-center gap-2.5 text-sm"><input type="checkbox" name="trustDevice" className="size-4 accent-primary" />Не питай на това устройство 30 дни</label>
    {state.error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{state.error}</p>}
    <button disabled={pending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">{pending && <LoaderCircle className="size-4 animate-spin" />}Влез</button>
    <p className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
      <button type="button" onClick={() => setBackup(!backup)} className="min-h-9 font-medium underline underline-offset-4">{backup ? "Имам телефона си" : "Нямам телефона си"}</button>
      <a href={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="inline-flex min-h-9 items-center text-muted-foreground underline underline-offset-4">Друг профил</a>
    </p>
    {backup ? <p className="text-xs text-muted-foreground">Нямаш и резервен код? Пиши на info@pakto.net от имейла, с който влизаш.</p> : null}
  </form>;
}

/** Its own form above the email one; the note under the email form covers a new account made here too. */
function GoogleSignIn({ next, signUp }: { next?: string; signUp: boolean }) {
  return <div className="mb-5">
    <form action={googleSignInAction}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <GoogleButton signUp={signUp} />
    </form>
    <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />или с имейл<span className="h-px flex-1 bg-border" /></div>
  </div>;
}

function GoogleButton({ signUp }: { signUp: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={cn("inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border bg-transparent px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60", signUp && "lg:h-13 lg:border-ink lg:bg-card lg:text-base")}>
    {pending ? <LoaderCircle className="size-4 animate-spin" /> : <svg viewBox="0 0 48 48" aria-hidden className="size-4.5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>}
    {signUp ? <SignupWords phone="Продължи с Google" general="Продължи с Google" legal="Продължете с Google" /> : "Продължи с Google"}
  </button>;
}

/** Outside the sign-in form (forms cannot nest), and on the panel after sign-up. */
function ResendConfirmation({ email, next }: { email: string; next?: string }) {
  const [state, formAction, pending] = useActionState(resendConfirmationAction, {});
  return <form noValidate action={formAction} className="space-y-2">
    <input type="hidden" name="email" value={email} />
    {next ? <input type="hidden" name="next" value={next} /> : null}
    {state.message
      ? <p role="status" className="rounded-xl bg-ok-tint px-3 py-2.5 text-sm text-ok">{state.message}</p>
      : <button disabled={pending} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border bg-background px-4 text-sm font-semibold disabled:opacity-60">{pending && <LoaderCircle className="size-4 animate-spin" />}Изпрати линка пак</button>}
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
  </form>;
}
