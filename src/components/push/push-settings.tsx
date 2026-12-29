"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  currentSubscription,
  disablePush,
  enablePush,
  isPhone,
  pushSupport,
  savedPush,
  type PushSupport,
} from "@/components/push/browser";
import { InstallSteps } from "@/components/push/install-steps";
import { SettingsSwitch } from "@/components/settings/auto-save-form";
import { SettingsGroup } from "@/components/settings/settings-group";
import { Button } from "@/components/ui/button";
import { testPushAction } from "@/modules/push/actions";
import { pushKindIds, pushKinds, type PushKind } from "@/modules/push/config";

/** Настройки, Известия: the notifications of the phone or computer the page is open on. */
export function PushSettings({
  userId,
  publicKey,
}: {
  userId: string;
  publicKey: string;
}) {
  const [state, setState] = useState<{
    support: PushSupport;
    phone: boolean;
    kinds: PushKind[] | null;
  } | null>(null);
  const [working, startWork] = useTransition();

  // What the browser allows is known only in the browser.
  useEffect(() => {
    let live = true;
    void (async () => {
      const support = pushSupport();
      const on =
        support === "yes" &&
        Notification.permission === "granted" &&
        (await currentSubscription().catch(() => null));
      if (live)
        setState({
          support,
          phone: isPhone(),
          kinds: on ? (savedPush(userId)?.kinds ?? null) : null,
        });
    })();
    return () => {
      live = false;
    };
  }, [userId]);

  function change(kinds: PushKind[], message: string) {
    startWork(async () => {
      const result = await enablePush(userId, publicKey, kinds);
      if (result.error) {
        toast.error(result.error);
        setState((now) => now && { ...now, support: pushSupport() });
        return;
      }
      setState((now) => now && { ...now, support: "yes", kinds });
      toast.success(message);
    });
  }

  const place = state?.phone ? "телефон" : "компютър";
  return (
    <SettingsGroup
      title={
        state ? `Известия на този ${place}` : "Известия на това устройство"
      }
      description="Идват и когато Pakto е затворен. На заключен екран не се вижда име на клиент."
      action={
        state?.kinds ? (
          <span className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              isDisabled={working}
              className="h-9"
              onPress={() =>
                startWork(async () => {
                  const subscription = await currentSubscription();
                  const result = await testPushAction({
                    endpoint: subscription?.endpoint ?? "",
                  });
                  if (result?.error) toast.error(result.error);
                  else toast.success("Пробното известие е изпратено");
                })
              }
            >
              Изпрати пробно
            </Button>
            <Button
              variant="outline"
              isDisabled={working}
              className="h-9"
              onPress={() =>
                startWork(async () => {
                  const result = await disablePush();
                  if (result.error) toast.error(result.error);
                  else {
                    setState((now) => now && { ...now, kinds: null });
                    toast.success("Известията са спрени");
                  }
                })
              }
            >
              Спри
            </Button>
          </span>
        ) : null
      }
    >
      {state?.kinds ? (
        pushKindIds.map((kind) => (
          <label
            key={kind}
            className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-4 py-2.5 transition-colors hover:bg-muted/40 sm:px-5"
          >
            <span>
              {pushKinds[kind].label}
              <span className="block text-xs text-muted-foreground">
                {pushKinds[kind].detail}
              </span>
            </span>
            <SettingsSwitch
              checked={state.kinds!.includes(kind)}
              disabled={working}
              onChange={(event) =>
                change(
                  event.target.checked
                    ? [...state.kinds!, kind]
                    : state.kinds!.filter((item) => item !== kind),
                  "Запазено",
                )
              }
            />
          </label>
        ))
      ) : (
        <div className="grid min-h-20 content-center gap-3 px-4 py-4 sm:px-5">
          {state?.support === "yes" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-56">
                За наближаващ срок, заседание и среща, нов акт, промяна в
                заседание и когато клиентът изпрати документ. Сутрин в 7:30:
                какво имаш днес.
              </p>
              <Button
                isDisabled={working}
                className="h-10"
                onPress={() => change(pushKindIds, "Известията са включени")}
              >
                {working ? "Включва се…" : "Включи известията"}
              </Button>
            </div>
          ) : state?.support === "install" ? (
            <>
              <p>
                На iPhone и iPad известията работят, когато Pakto е на началния
                екран:
              </p>
              <InstallSteps />
            </>
          ) : state?.support === "denied" ? (
            <p>
              Известията от Pakto са забранени в браузъра. Разреши ги от
              настройките му за pakto.net и отвори страницата отново.
            </p>
          ) : state ? (
            <p>
              Този браузър не поддържа известия. Отвори Pakto в Chrome, Edge,
              Firefox или Safari.
            </p>
          ) : null}
        </div>
      )}
    </SettingsGroup>
  );
}
