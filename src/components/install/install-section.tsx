import { renderSVG } from "uqr";

import { InstallGuide } from "@/components/install/install-guide";
import { InstallStatus } from "@/components/install/install-status";
import { appUrl } from "@/lib/env/public";

/** "Pakto на телефона" in "Как работи"; "Какво ново", "Още" and the notification settings link to #telefon. */
export function InstallSection({ legal }: { legal: boolean }) {
  const address = appUrl("/app/guide#telefon").href;
  return (
    <section
      id="telefon"
      className="scroll-mt-[calc(4.75rem+env(safe-area-inset-top))] border border-ink bg-card p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-6">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold">Pakto на телефона</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Сложи иконата на началния екран и отваряй Pakto на цял екран, като
            всяко друго приложение.{" "}
            {legal
              ? "После включи известията: за срок, нов акт, промяна в заседание и документ от клиент. "
              : null}
            Инсталира се направо от браузъра.
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          <p className="max-w-28 text-right text-xs text-muted-foreground">
            Сканирай с камерата на телефона
          </p>
          <div
            role="img"
            aria-label={`QR код към ${address}`}
            className="size-24 [&>svg]:size-full"
            dangerouslySetInnerHTML={{
              __html: renderSVG(address, { border: 0 }),
            }}
          />
        </div>
      </div>
      <div className="mt-4 grid gap-4 empty:hidden">
        <InstallStatus legal={legal} />
      </div>
      <div className="mt-4">
        <InstallGuide voice="informal" legal={legal} />
      </div>
      <p className="mt-4 text-sm leading-6 text-muted-foreground">
        {legal
          ? "На iPhone известията искат iOS 16.4 или по-нова версия и работят само когато Pakto е отворен от иконата. "
          : null}
        За работа с Pakto е нужен интернет.
      </p>
    </section>
  );
}
