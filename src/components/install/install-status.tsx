"use client";

import Link from "next/link";
import { Check, Download } from "lucide-react";

import { useInstalled, useInstallOffer } from "@/components/install/device";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The short way for this device: already installed, or one button where Chrome can install by itself. */
export function InstallStatus({ legal }: { legal: boolean }) {
  const installed = useInstalled();
  const install = useInstallOffer();
  if (installed)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 bg-ok-tint px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Check className="size-4 shrink-0 text-ok" />
          Pakto вече е инсталиран на това устройство.
        </p>
        {legal ? (
          <Link
            href="/app/settings/notifications"
            className={cn(buttonVariants({ variant: "outline" }), "h-10")}
          >
            Към известията
          </Link>
        ) : null}
      </div>
    );
  if (!install) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-tint px-4 py-3">
      <p className="min-w-0 flex-1 basis-52 text-sm">
        Това устройство може да инсталира Pakto направо оттук.
      </p>
      <Button className="h-11 px-4" onPress={install}>
        <Download /> Инсталирай Pakto
      </Button>
    </div>
  );
}
