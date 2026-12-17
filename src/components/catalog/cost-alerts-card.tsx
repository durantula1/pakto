import Link from "next/link";

import { documentCode } from "@/modules/change-orders/labels";
import { groupByItem, type CostAlert } from "@/modules/catalog/costs";
import { currencySymbol, formatAmount } from "@/lib/money";

const offersWord = (count: number) =>
  count === 1 ? "1 оферта" : `${count} оферти`;
const shownOffers = 5;

/**
 * "Днес" for a firm that enters purchase prices: open offers that earn less because a material got
 * more expensive, by material and by offer. Shown only to people who see finances, only when there is one.
 */
export function CostAlertsCard({ alerts }: { alerts: CostAlert[] }) {
  if (!alerts.length) return null;
  const items = groupByItem(alerts);
  const currency = alerts[0]!.currency;
  const euro = (value: number) =>
    `${formatAmount(value.toFixed(2))} ${currencySymbol(currency)}`;
  const loss = alerts.reduce((sum, alert) => sum + alert.loss, 0);
  return (
    <section
      id="cost-alerts"
      aria-labelledby="cost-alerts-title"
      className="scroll-mt-20 border border-l-4 border-ink border-l-late bg-card"
    >
      <div className="flex flex-col gap-1 p-4">
        <p className="font-mono text-xs tracking-wide text-late-ink uppercase">
          Поскъпнали материали
        </p>
        <h2
          id="cost-alerts-title"
          className="text-lg font-semibold tracking-tight"
        >
          В {offersWord(alerts.length)} ще спечелиш по-малко
        </h2>
        <p className="text-sm">
          Общо{" "}
          <span className="font-mono font-semibold text-late-ink tabular-nums">
            −{euro(loss)}
          </span>
          , защото{" "}
          {items.length === 1
            ? "един материал поскъпна"
            : `${items.length} материала поскъпнаха`}{" "}
          след изпращането на офертите.
        </p>
      </div>
      <ul className="divide-y border-t border-ink">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
          >
            <span className="min-w-0">
              <span className="block font-medium break-words">{item.name}</span>
              <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                купуваш го за {euro(item.from)} → {euro(item.to)}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-mono font-semibold text-late-ink tabular-nums">
                −{euro(item.loss)}
              </span>
              <span className="block text-xs text-muted-foreground">
                в {offersWord(item.offers)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <ul className="divide-y border-t border-ink">
        {alerts.slice(0, shownOffers).map((alert) => (
          <li key={alert.offerId}>
            <Link
              href={`/app/offers/${alert.offerId}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
            >
              <span className="min-w-0">
                <span className="block font-medium break-words">
                  {alert.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  <span className="font-mono">
                    {documentCode("offer", alert.sequenceNumber)}
                  </span>{" "}
                  · {alert.projectName} ·{" "}
                  {alert.pending ? "чака клиента" : "договорена"}
                </span>
              </span>
              <span className="shrink-0 font-mono text-late-ink tabular-nums">
                −{euro(alert.loss)} →
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {alerts.length > shownOffers ? (
        <p className="border-t border-ink px-4 py-2.5 text-xs text-muted-foreground">
          И още {offersWord(alerts.length - shownOffers)}. Отвори всяка, за да
          подготвиш нова версия с новите цени.
        </p>
      ) : null}
    </section>
  );
}
