import {
  removePushDeviceAction,
  savePushDeviceAction,
} from "@/modules/push/actions";
import {
  laterPushKinds,
  pushKindIds,
  type PushKind,
} from "@/modules/push/config";

/** The browser's side of the notifications on a phone or computer. The choice is kept per device. */

const KEY = "pakto:push";
/** Set once this visit has checked that the server still knows the device. */
export const SYNCED = "pakto:push-synced";
/** `v` 2: chosen when "Днес" and the hearings and meetings were already on the list. */
type Saved = { user: string; kinds: PushKind[]; v?: number };

export type PushSupport = "yes" | "install" | "denied" | "no";

const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const isPhone = () => isApple() || /Android/.test(navigator.userAgent);

/** On an iPhone notifications work only from the Pakto icon on the home screen. */
export function pushSupport(): PushSupport {
  const ready =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (!ready)
    return isApple() && !matchMedia("(display-mode: standalone)").matches
      ? "install"
      : "no";
  return Notification.permission === "denied" ? "denied" : "yes";
}

export function savedPush(user: string): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved;
    if (saved?.user !== user || !Array.isArray(saved.kinds)) return null;
    const kinds = saved.kinds.filter((kind) => pushKindIds.includes(kind));
    // The same rule as in the migration that added the new kinds.
    if (!saved.v && kinds.includes("deadline"))
      kinds.push(...laterPushKinds.filter((kind) => !kinds.includes(kind)));
    return { user, kinds };
  } catch {
    return null;
  }
}

function keep(value: Saved | null) {
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify({ ...value, v: 2 }));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: the choice lasts as long as the subscription.
  }
}

const base64url = (buffer: ArrayBuffer | null) =>
  buffer
    ? btoa(String.fromCharCode(...new Uint8Array(buffer)))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "")
    : "";

export async function currentSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration("/");
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

/** Turns this browser on, or saves a changed choice. The permission question comes from the browser. */
export async function enablePush(
  user: string,
  publicKey: string,
  kinds: PushKind[],
): Promise<{ error?: string }> {
  try {
    if (
      Notification.permission !== "granted" &&
      (await Notification.requestPermission()) !== "granted"
    )
      return { error: "Браузърът не разреши известията." };
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    // Made with another key (the server's secret was changed): it would never get a message again.
    if (
      subscription &&
      base64url(subscription.options.applicationServerKey) !== publicKey
    ) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    });
    const result = await savePushDeviceAction({
      endpoint: subscription.endpoint,
      p256dh: base64url(subscription.getKey("p256dh")),
      auth: base64url(subscription.getKey("auth")),
      kinds,
      device: isPhone() ? "phone" : "computer",
    });
    if (result?.error) return { error: result.error };
    keep({ user, kinds });
    return {};
  } catch (cause) {
    console.error("[push]", cause);
    return {
      error: "Браузърът не успя да включи известията. Опитай отново.",
    };
  }
}

export async function disablePush(): Promise<{ error?: string }> {
  keep(null);
  try {
    const subscription = await currentSubscription();
    if (!subscription) return {};
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    return (await removePushDeviceAction({ endpoint })) ?? {};
  } catch {
    return { error: "Известията не бяха спрени. Опитай отново." };
  }
}

/** On sign-out the device stops getting messages; the same person gets them back after signing in again. */
export async function pausePush() {
  try {
    sessionStorage.removeItem(SYNCED);
    const subscription = await currentSubscription();
    if (subscription)
      await removePushDeviceAction({ endpoint: subscription.endpoint });
  } catch {
    // Signing out never waits for this.
  }
}
