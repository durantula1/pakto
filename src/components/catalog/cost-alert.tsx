import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { currencySymbol, formatAmount } from "@/lib/money";
import { acknowledgeOfferCostsAction } from "@/modules/catalog/actions";
import type { CostAlert } from "@/modules/catalog/costs";

const percent = new Intl.NumberFormat("bg-BG", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});
const quantity = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 3 });
const euro = (value: number, currency: string) =>
  `${formatAmount(value.toFixed(2))} ${currencySymbol(currency)}`;

/**
 * On the offer page, for people who see finances: a material in this offer got more expensive since it was
 * written. Says how much less the firm earns and offers a new version with the new prices.
 */
export function OfferCostAlert({
  alert,
  editHref,
  canEdit,
}: {
  alert: CostAlert;
  editHref: string;
  canEdit: boolean;
}) {
  const { currency } = alert;
  return (
    <section
      aria-labelledby="cost-alert-title"
      className="border border-l-4 border-ink border-l-late bg-card"
    >
      <div className="flex flex-col gap-3 p-4">
        <p className="font-mono text-xs tracking-wide text-late-ink uppercase">
          Поскъпнал материал · вижда се само от теб
        </p>
        <h2
          id="cost-alert-title"
          className="text-lg font-semibold tracking-tight"
        >
          От тази оферта ще спечелиш с{" "}
          <span className="text-late-ink">{euro(alert.loss, currency)}</span>{" "}
          по-малко
        </h2>
        <ul className="flex flex-col gap-1 text-sm">
          {alert.raised.map((line) => (
            <li key={line.lineItemId}>
              <span className="font-medium">{line.itemName}</span> вече го
              купуваш за{" "}
              <span className="font-mono tabular-nums">
                {euro(line.currentCost, currency)}
              </span>{" "}
              вместо{" "}
              <span className="font-mono tabular-nums">
                {euro(line.baseCost, currency)}
              </span>
              {line.quantity !== 1 ? (
                <span className="text-muted-foreground">
                  {" "}
                  × {quantity.format(line.quantity)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {alert.marginBefore !== null && alert.marginNow !== null ? (
          <p className="text-sm">
            Печалбата пада от{" "}
            <span className="font-mono tabular-nums">
              {percent.format(alert.marginBefore)} %
            </span>{" "}
            на{" "}
            <span className="font-mono font-semibold text-late-ink tabular-nums">
              {percent.format(alert.marginNow)} %
            </span>
            .
          </p>
        ) : null}
        {!alert.pending ? (
          <p className="text-sm text-muted-foreground">
            Офертата вече е договорена. Ако искаш, предложи на клиента нова
            версия с новите цени.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <Link
              href={alert.revisable ? `${editHref}?newPrices=1` : editHref}
              className="inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              {alert.revisable
                ? "Подготви оферта с новите цени"
                : "Отвори черновата"}
            </Link>
          ) : null}
          <ConfirmDialog
            trigger={
              <Button type="button" variant="outline" className="h-10">
                Остави я така
              </Button>
            }
            title="Да оставя ли офертата така?"
            description="Предупреждението изчезва. Ще се появи пак само ако материалът поскъпне още."
            confirmLabel="Остави я така"
            tone="default"
            action={acknowledgeOfferCostsAction}
            fields={{
              changeOrderId: alert.offerId,
              revisionId: String(alert.revisionId),
            }}
            success="Предупреждението е скрито"
          />
        </div>
        {canEdit && alert.revisable ? (
          <p className="text-xs text-muted-foreground">
            Новата версия е чернова. Преглеждаш я, преди да я изпратиш. Клиентът
            не получава нищо сам.
          </p>
        ) : null}
      </div>
    </section>
  );
}
