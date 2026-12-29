"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";

import {
  enablePush,
  isPhone,
  pushSupport,
  savedPush,
  SYNCED,
} from "@/components/push/browser";
import { InstallSteps } from "@/components/push/install-steps";
import { PUSH_OFFER_EVENT } from "@/components/push/offer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pushKindIds } from "@/modules/push/config";

const ASKED = "pakto:push-asked";

/**
 * In the law firm's layout. Asks once per device, right after a deadline is saved, and keeps a device
 * that is already on registered on the server (once per visit).
 */
export function PushOffer({
  userId,
  publicKey,
}: {
  userId: string;
  publicKey: string;
}) {
  const [open, setOpen] = useState<"yes" | "install" | null>(null);
  const [phone, setPhone] = useState(false);
  const [working, startWork] = useTransition();

  useEffect(() => {
    const support = pushSupport();
    const saved = savedPush(userId);
    if (
      saved &&
      support === "yes" &&
      Notification.permission === "granted" &&
      sessionStorage.getItem(SYNCED) !== userId
    ) {
      sessionStorage.setItem(SYNCED, userId);
      void enablePush(userId, publicKey, saved.kinds);
    }
    const offer = () => {
      const now = pushSupport();
      if (savedPush(userId) || localStorage.getItem(ASKED)) return;
      if (now !== "yes" && now !== "install") return;
      localStorage.setItem(ASKED, "1");
      setPhone(isPhone());
      setOpen(now);
    };
    window.addEventListener(PUSH_OFFER_EVENT, offer);
    return () => window.removeEventListener(PUSH_OFFER_EVENT, offer);
  }, [userId, publicKey]);

  function enable() {
    startWork(async () => {
      const result = await enablePush(userId, publicKey, pushKindIds);
      if (result.error) toast.error(result.error);
      else toast.success("Известията са включени");
      setOpen(null);
    });
  }

  return (
    <Dialog isOpen={Boolean(open)} onOpenChange={() => setOpen(null)}>
      <DialogHeader>
        <DialogTitle>
          {phone
            ? "Да ти напомним ли и на телефона?"
            : "Да ти напомним ли и на компютъра?"}
        </DialogTitle>
        <DialogDescription>
          За наближаващ срок, заседание и среща, нов акт, преместено заседание и
          когато клиентът изпрати документ. На заключен екран не се вижда име на
          клиент.
        </DialogDescription>
      </DialogHeader>
      {open === "install" ? (
        <InstallSteps onNavigate={() => setOpen(null)} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {open === "install" ? (
          <Button onPress={() => setOpen(null)} className="h-11 flex-1">
            Разбрах
          </Button>
        ) : (
          <>
            <Button
              isDisabled={working}
              onPress={enable}
              className="h-11 flex-1"
            >
              {working ? "Включва се…" : "Включи известията"}
            </Button>
            <Button
              variant="outline"
              onPress={() => setOpen(null)}
              className="h-11 flex-1"
            >
              Не сега
            </Button>
          </>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Можеш да го промениш в{" "}
        <Link
          href="/app/settings/notifications"
          onClick={() => setOpen(null)}
          className="underline underline-offset-2"
        >
          Настройки, Известия
        </Link>
        .
      </p>
    </Dialog>
  );
}
