"use server";

import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { renderSVG } from "uqr";

import { allowAuthAttempt } from "@/lib/auth/limits";
import { auth, getSessionUser } from "@/lib/auth/server";
import { escapeHtml, sendEmail } from "@/lib/email/send";

const TOO_MANY =
  "Твърде много опити за кратко време. Изчакай няколко минути и опитай пак.";

export type SecondCodeSetup = {
  /** An SVG picture for the phone's camera. */
  qr: string;
  /** The same key to type by hand. */
  secret: string;
  codes: string[];
};

async function guard() {
  const user = await getSessionUser();
  if (!user) throw new Error("Сесията е изтекла. Влез отново.");
  return { user, allowed: await allowAuthAttempt("code", user.id) };
}

function failure(error: unknown) {
  if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD")
    return { error: "Паролата не е правилна." };
  if (isAPIError(error) && error.status === "TOO_MANY_REQUESTS")
    return { error: TOO_MANY };
  if (
    isAPIError(error) &&
    /INVALID_CODE|INVALID_TWO_FACTOR/.test(error.body?.code ?? "")
  )
    return {
      error: "Кодът не е верен. Провери дали часът на телефона е точен.",
    };
  console.error("[second-code]", isAPIError(error) ? error.body?.code : error);
  return { error: "Не стана. Опитай отново." };
}

/** Turning the code off or on is told by email, so nobody does it behind the owner's back. */
function tell(user: { id: string; email: string }, on: boolean) {
  const text = on
    ? "Вторият код при вход вече е включен за профила ти в Pakto. След паролата ще се иска код от телефона ти."
    : "Вторият код при вход е изключен за профила ти в Pakto. Ако не си го направил ти, смени паролата си веднага от „Забравена парола“.";
  void sendEmail({
    kind: "auth_second_code",
    to: user.email,
    subject: on
      ? "Вторият код е включен в Pakto"
      : "Вторият код е изключен в Pakto",
    text: `Здравей!\n\n${text}`,
    html: `<p>Здравей!</p><p>${escapeHtml(text)}</p>`,
  }).catch((cause) => console.error("[second-code] email", cause));
}

/** The first step: the password, then a new key for the phone. Nothing is on until a code from it is confirmed. */
export async function startSecondCodeAction(
  password: string,
): Promise<{ setup?: SecondCodeSetup; error?: string }> {
  const { allowed } = await guard();
  if (!allowed) return { error: TOO_MANY };
  try {
    const result = await auth.api.enableTwoFactor({
      body: { password: String(password).slice(0, 200) },
      headers: await headers(),
    });
    if (result.method !== "totp" || !result.totpURI || !result.backupCodes)
      return { error: "Не стана. Опитай отново." };
    return {
      setup: {
        qr: renderSVG(result.totpURI, { border: 2 }),
        secret: new URL(result.totpURI).searchParams.get("secret") ?? "",
        codes: result.backupCodes,
      },
    };
  } catch (error) {
    return failure(error);
  }
}

export async function confirmSecondCodeAction(
  code: string,
): Promise<{ error?: string }> {
  const { user, allowed } = await guard();
  if (!allowed) return { error: TOO_MANY };
  const digits = String(code).replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return { error: "Въведи 6-те цифри." };
  try {
    await auth.api.verifyTOTP({
      body: { code: digits },
      headers: await headers(),
    });
  } catch (error) {
    return failure(error);
  }
  tell(user, true);
  revalidatePath("/app/settings");
  return {};
}

export async function disableSecondCodeAction(
  password: string,
): Promise<{ error?: string }> {
  const { user, allowed } = await guard();
  if (!allowed) return { error: TOO_MANY };
  try {
    await auth.api.disableTwoFactor({
      body: { password: String(password).slice(0, 200) },
      headers: await headers(),
    });
  } catch (error) {
    return failure(error);
  }
  tell(user, false);
  revalidatePath("/app/settings");
  return {};
}

/** New spare codes; the old ones stop working. */
export async function newBackupCodesAction(
  password: string,
): Promise<{ codes?: string[]; error?: string }> {
  const { allowed } = await guard();
  if (!allowed) return { error: TOO_MANY };
  try {
    const result = await auth.api.generateBackupCodes({
      body: { password: String(password).slice(0, 200) },
      headers: await headers(),
    });
    return { codes: result.backupCodes };
  } catch (error) {
    return failure(error);
  }
}
