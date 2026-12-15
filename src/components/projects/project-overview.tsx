import { Check } from "lucide-react";
import { sofiaTodayIso } from "@/lib/sofia-today";

import { Badge } from "@/components/ui/badge";
import { PaidBar } from "@/components/projects/paid-bar";
import {
  ClaimPaymentRow,
  DisputeReceiptRow,
} from "@/components/portal/inline-forms";
import { BillLine, PaperLabel, Quote } from "@/components/portal/paper";
import { cn } from "@/lib/utils";
import {
  documentName,
  formatDay,
  formatShortDay,
} from "@/modules/change-orders/labels";
import type { ScopeView } from "@/modules/projects/scope";
import {
  cents,
  formatCents,
  type ProjectState,
} from "@/modules/projects/state";

const paymentLabels: Record<string, string> = {
  deposit: "Аванс",
  progress: "Междинно",
  final: "Окончателно",
  other: "Друго",
};
const methodLabels: Record<string, string> = {
  cash: "в брой",
  bank: "банков превод",
  card: "карта",
  other: "друго",
};

/** A client's "I paid" that the company has not confirmed yet, or rejected with a reason. */
export type PortalClaim = {
  id: string;
  amount: string;
  currency: string;
  paidOn: string;
  status: "pending" | "confirmed" | "rejected";
  response: string | null;
  installmentId: string | null;
  offerId: string | null;
};

const today = () => sofiaTodayIso();
const sofiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" });

/**
 * The portal's bill, written as the calculation the client would do on paper: what was agreed, minus
 * what was paid, equals what is left. What the agreed sum is made of is listed under "Какво сте договорили".
 */
export function PortalSummary({
  state,
  view,
}: {
  state: ProjectState;
  view: ScopeView;
}) {
  if (!view.hasAgreement) return null;
  const left = view.remainingMinor;
  return (
    <section className="rounded-3xl bg-card p-5">
      <div className="space-y-2">
        <BillLine
          label="Договорено"
          amount={formatCents(view.contractMinor, view.currency)}
        />
        <BillLine
          label="Платено"
          amount={`− ${formatCents(view.paidMinor, view.currency)}`}
          muted
        />
      </div>
      <BillLine
        className={cn(
          "mt-3 border-t-[3px] border-double border-foreground/25 pt-3",
          left > 0n && "text-blue",
        )}
        strong
        label={
          left > 0n
            ? "Остава да платите"
            : left < 0n
              ? "Надплатено"
              : "Изплатено изцяло"
        }
        amount={formatCents(left < 0n ? -left : left, view.currency)}
      />
      {left < 0n ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Платили сте повече от договореното. Ако това не е уговорено, питайте
          фирмата.
        </p>
      ) : null}
      {state.unassigned.receiptsCount ? (
        <Quote className="mt-3 text-muted-foreground">
          {formatCents(state.unassigned.paidMinor, state.currency)} от
          плащанията ви още не са отнесени към конкретна оферта. Влизат в
          платеното.
        </Quote>
      ) : null}
    </section>
  );
}

/**
 * The work schedule the client sees, one line per stage with its date first. A stage that moved
 * says where it was and why.
 */
export function PortalSchedule({
  view,
  foldDone = false,
}: {
  view: ScopeView;
  /** Fold the finished stages into one "N завършени" row, so the current one leads (the client's project page). */
  foldDone?: boolean;
}) {
  const now = today();
  if (!view.hasAgreement)
    return (
      <section className="rounded-3xl bg-card p-5">
        <p className="text-sm leading-6 text-muted-foreground">
          Графикът ще се появи тук, след като одобрите офертата.
        </p>
      </section>
    );
  const next = view.milestones.find((item) => item.status !== "completed");
  const done = view.milestones.filter(
    (item) => item.status === "completed",
  ).length;
  const name = (offerId: string | null) => {
    const offer = view.offers.find((item) => item.id === offerId);
    return view.offers.length > 1 && offer
      ? documentName("offer", offer.sequenceNumber)
      : null;
  };
  return (
    <section className="rounded-3xl bg-card px-3 py-4 sm:px-5">
      <p className="flex flex-wrap items-center gap-2 px-1 text-sm">
        {view.milestones.length ? (
          <span className="border border-ok bg-ok-tint px-3 py-1 font-medium text-ok-ink">
            {done} от {view.milestones.length}{" "}
            {view.milestones.length === 1 ? "етап готов" : "етапа готови"}
          </span>
        ) : null}
        {view.deadline ? (
          <span className="bg-muted px-3 py-1 text-muted-foreground">
            Краен срок{" "}
            <strong className="font-semibold text-foreground">
              {formatDay(view.deadline)}
            </strong>
          </span>
        ) : null}
      </p>
      {view.milestones.length ? (
        <StageList
          view={view}
          now={now}
          next={next}
          name={name}
          foldDone={foldDone}
        />
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Фирмата още не е добавила етапи.
        </p>
      )}
    </section>
  );
}

function StageList({
  view,
  now,
  next,
  name,
  foldDone,
}: {
  view: ScopeView;
  now: string;
  next: ScopeView["milestones"][number] | undefined;
  name: (offerId: string | null) => string | null;
  foldDone: boolean;
}) {
  const finished = view.milestones.filter(
    (item) => item.status === "completed",
  );
  const fold = foldDone && next && finished.length > 1;
  const shown = fold
    ? view.milestones.filter((item) => item.status !== "completed")
    : view.milestones;
  /** One stage as an itinerary row: its date on the left, a dot on the rail, and a card; `line` runs the rail on. */
  const stage = (item: ScopeView["milestones"][number], line: boolean) => {
    const completed = item.status === "completed";
    const current = item.id === next?.id;
    const overdue = !completed && item.dueOn < now;
    const offerName = name(item.offerId);
    const change = item.changeOrderId
      ? view.changes.find((entry) => entry.id === item.changeOrderId)
      : null;
    const [day, month] = formatShortDay(
      completed && item.completedAt
        ? sofiaDay.format(item.completedAt)
        : item.dueOn,
    ).split(" ");
    const when = completed
      ? "Завършен"
      : overdue
        ? `Срокът беше ${formatShortDay(item.dueOn)}`
        : item.status === "in_progress"
          ? "В момента"
          : current
            ? "Следва"
            : "Предстои";
    return (
      <li
        key={item.id}
        className="grid grid-cols-[2.75rem_1rem_minmax(0,1fr)] gap-x-2.5"
      >
        <p
          className={cn(
            "pt-3 text-right leading-none",
            !completed && !current && "text-muted-foreground",
          )}
        >
          <span className="block text-lg font-semibold tabular-nums">
            {day}
          </span>
          <span className="text-xs text-muted-foreground">{month}</span>
        </p>
        <div className="flex flex-col items-center">
          <span
            className={cn(
              "mt-4 grid size-4 shrink-0 place-items-center",
              completed
                ? "bg-ok-tint"
                : current
                  ? "bg-primary ring-4 ring-primary/25"
                  : "border-2 border-foreground/25 bg-card",
            )}
          >
            {completed ? <Check className="size-2.5" strokeWidth={4} /> : null}
          </span>
          {line ? (
            <span className="w-0.5 flex-1 border-l-2 border-dashed border-foreground/15" />
          ) : null}
        </div>
        <div className="min-w-0 pb-3">
          <div
            className={cn(
              "rounded-2xl px-3.5 py-3",
              current
                ? "bg-ink text-paper"
                : completed
                  ? "bg-ok-tint/60"
                  : "bg-muted/60",
            )}
          >
            <p className={cn("font-semibold", current && "text-white")}>
              {item.title}
              {offerName || change ? (
                <span
                  className={cn(
                    "ml-1.5 text-xs font-normal",
                    current ? "text-paper/70" : "text-muted-foreground",
                  )}
                >
                  {[
                    offerName,
                    change
                      ? `от ${documentName("change", change.sequenceNumber)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
            </p>
            <p
              className={cn(
                "text-sm",
                current ? "text-paper/75" : "text-muted-foreground",
                overdue &&
                  (current ? "font-medium text-primary" : "text-destructive"),
              )}
            >
              {when}
            </p>
            {item.previousDueOn && !completed ? (
              <Quote
                tone="warning"
                className={cn(
                  "mt-1 text-xs",
                  current ? "text-paper/75" : "text-muted-foreground",
                )}
              >
                Преместен от {formatDay(item.previousDueOn)}
                {item.dueChangeReason ? ` · ${item.dueChangeReason}` : ""}
              </Quote>
            ) : null}
          </div>
        </div>
      </li>
    );
  };
  return (
    <>
      {fold ? (
        <details className="group mt-4 [&>summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 items-center gap-3 pl-[3.125rem] text-sm">
            <span className="grid size-6 shrink-0 place-items-center bg-ok-tint">
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            <span className="font-medium">
              {finished.length} завършени етапа
            </span>
            <span className="text-muted-foreground underline-offset-4 group-open:hidden hover:underline">
              покажи
            </span>
          </summary>
          <ol className="mt-2">{finished.map((item) => stage(item, true))}</ol>
        </details>
      ) : null}
      <ol className={fold ? "mt-3" : "mt-4"}>
        {shown.map((item, index) => stage(item, index < shown.length - 1))}
      </ol>
    </>
  );
}

type Receipt = ProjectState["receipts"][number];

/** A payment for an installment is called what the plan calls it, so "Аванс" reads the same in both lists. */
function receiptLabel(
  receipt: Receipt,
  installments: ScopeView["installments"],
) {
  if (receipt.correctionOfId) return "Коригирана сума";
  return (
    installments.find((item) => item.id === receipt.installmentId)?.title ??
    paymentLabels[receipt.kind] ??
    "Плащане"
  );
}

/** One statement line: date, what, amount. */
function Entry({
  date,
  title,
  sub,
  amount,
  badge,
  className,
}: {
  date: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  amount: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 text-sm sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]",
        className,
      )}
    >
      <span className="hidden text-xs text-muted-foreground tabular-nums sm:block">
        {date}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">
          <span className="tabular-nums sm:hidden">
            {date}
            {sub ? " · " : ""}
          </span>
          {sub}
        </span>
      </span>
      <span className="flex flex-col items-end gap-1">
        <span className="font-semibold tabular-nums">{amount}</span>
        {badge}
      </span>
    </div>
  );
}

/**
 * Payments as a bank statement: one balance line, the plan with "Платих" on each open installment,
 * then every payment (the client's own unconfirmed ones first). Answers and disputes are quotes
 * under their line; every form opens in place.
 */
export function PortalPayments({
  view,
  portalPublicId,
  claims,
  canAct,
  showBalance = true,
  claimedElsewhere,
}: {
  view: ScopeView;
  portalPublicId: string;
  claims: PortalClaim[];
  canAct: boolean;
  /** Off under the project's money card, which already shows the balance. */
  showBalance?: boolean;
  /** The installment whose "Платих" already sits in the card above, so the plan does not offer it twice. */
  claimedElsewhere?: string;
}) {
  // With several offers each row says which one it belongs to: "Аванс" alone could be any of them.
  const offerOf = (offerId: string | null) => {
    const offer =
      view.offers.length > 1
        ? view.offers.find((item) => item.id === offerId)
        : undefined;
    return offer ? documentName("offer", offer.sequenceNumber) : null;
  };
  const settled = view.hasAgreement && view.remainingMinor <= 0n;
  const overpaid = view.remainingMinor < 0n;
  const pendingClaims = claims.filter((claim) => claim.status === "pending");
  // A refused "Платих" stops being shown once the company has recorded a payment for the same installment: the question is answered.
  const rejected = claims.filter(
    (claim) =>
      claim.status === "rejected" &&
      !(
        claim.installmentId &&
        view.receipts.some(
          (receipt) =>
            receipt.installmentId === claim.installmentId &&
            !receipt.correctionOfId,
        )
      ),
  );
  const now = today();
  const hasEntries =
    view.receipts.length > 0 || pendingClaims.length > 0 || rejected.length > 0;
  // With nothing recorded yet, one line in the balance card says so instead of a card of its own.
  const emptyInBalance = showBalance && !hasEntries;
  const balance = (
    <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
      {view.hasAgreement ? (
        <>
          <span>
            Платено{" "}
            <strong className="whitespace-nowrap tabular-nums">
              {formatCents(view.paidMinor, view.currency)}
            </strong>{" "}
            <span className="whitespace-nowrap text-muted-foreground">
              от {formatCents(view.contractMinor, view.currency)}
            </span>
          </span>
          <span
            className={cn(
              "font-semibold whitespace-nowrap tabular-nums",
              view.remainingMinor > 0n ? "text-blue" : "text-muted-foreground",
            )}
          >
            {/* Paid in full: the bar below already says "изплатено". */}
            {view.remainingMinor === 0n
              ? null
              : `${overpaid ? "надплатено" : "остава"} ${formatCents(overpaid ? -view.remainingMinor : view.remainingMinor, view.currency)}`}
          </span>
        </>
      ) : (
        <span>
          Платено до момента{" "}
          <strong className="tabular-nums">
            {formatCents(view.paidMinor, view.currency)}
          </strong>
        </span>
      )}
    </p>
  );

  return (
    <div className="space-y-5">
      {showBalance ? (
        <section className="rounded-3xl bg-card px-5 py-4">
          {canAct && !settled ? (
            <ClaimPaymentRow
              row={balance}
              stack
              trigger="Отбележете плащане"
              portalPublicId={portalPublicId}
              offerId={view.offer?.id ?? null}
            />
          ) : (
            balance
          )}
          {view.hasAgreement ? (
            <PaidBar
              className="mt-3"
              paidMinor={view.paidMinor}
              contractMinor={view.contractMinor}
            />
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              {view.scope === "none"
                ? "Плащания, които още не са отнесени към конкретна оферта."
                : "Колко остава ще се вижда тук, след като одобрите офертата."}
            </p>
          )}
          {emptyInBalance ? (
            <p className="mt-3 border-t border-dashed pt-3 text-sm text-muted-foreground">
              Още няма записани плащания.
            </p>
          ) : null}
        </section>
      ) : canAct && !settled ? (
        <section className="rounded-3xl bg-card px-5 py-3">
          <ClaimPaymentRow
            row={
              <span className="text-sm text-muted-foreground">
                Платили сте нещо, което не е тук?
              </span>
            }
            trigger="Отбележете плащане"
            triggerClassName="h-10 px-3 text-sm"
            portalPublicId={portalPublicId}
            offerId={view.offer?.id ?? null}
          />
        </section>
      ) : null}

      {view.installments.length ? (
        <section className="space-y-2">
          <PaperLabel>Платежен план</PaperLabel>
          <ol className="divide-y divide-dashed rounded-3xl bg-card px-5">
            {view.installments.map((item) => {
              const claimed = pendingClaims.some(
                (claim) => claim.installmentId === item.id,
              );
              // Paid in full or more: nothing on the plan is due, however the payments were assigned.
              const paid =
                item.remainingMinor <= 0n ||
                (view.hasAgreement && view.remainingMinor <= 0n);
              const overdue = !paid && item.dueOn < now;
              const row = (
                <Entry
                  date={formatDay(item.dueOn)}
                  title={item.title}
                  sub={
                    [
                      offerOf(item.offerId),
                      !paid && item.receivedMinor > 0n
                        ? `платено ${formatCents(item.receivedMinor, item.currency)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || null
                  }
                  amount={formatCents(cents(item.amount), item.currency)}
                  badge={
                    paid ? (
                      <Badge variant="success-soft">Платено</Badge>
                    ) : claimed ? (
                      <Badge variant="warning-soft">
                        Чака потвърждение от фирмата
                      </Badge>
                    ) : overdue ? (
                      <Badge variant="danger-soft">Просрочено</Badge>
                    ) : null
                  }
                />
              );
              return (
                <li key={item.id} className="py-3">
                  {!paid &&
                  !claimed &&
                  canAct &&
                  item.id !== claimedElsewhere ? (
                    <ClaimPaymentRow
                      row={row}
                      trigger="Платих"
                      portalPublicId={portalPublicId}
                      offerId={item.offerId}
                      installmentId={item.id}
                      amount={(
                        Number(
                          item.remainingMinor < view.remainingMinor ||
                            view.remainingMinor <= 0n
                            ? item.remainingMinor
                            : view.remainingMinor,
                        ) / 100
                      ).toFixed(2)}
                    />
                  ) : (
                    row
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {emptyInBalance ? null : (
        <section className="space-y-2">
          {/* "Получени", not "Плащания": the page heading above already says that. */}
          <PaperLabel>Получени</PaperLabel>
          {hasEntries ? (
            <ol className="divide-y divide-dashed rounded-3xl bg-card px-5">
              {[...pendingClaims, ...rejected].map((claim) => (
                <li key={claim.id} className="py-3">
                  <Entry
                    date={formatDay(claim.paidOn)}
                    title="Отбелязано от вас"
                    sub={
                      claim.status === "pending"
                        ? "влиза в платеното, след като фирмата го потвърди"
                        : null
                    }
                    amount={
                      <span className="text-muted-foreground">
                        {formatCents(cents(claim.amount), claim.currency)}
                      </span>
                    }
                    badge={
                      claim.status === "pending" ? (
                        <Badge variant="warning-soft">
                          Чака потвърждение от фирмата
                        </Badge>
                      ) : (
                        <Badge variant="danger-soft">Непотвърдено</Badge>
                      )
                    }
                  />
                  {claim.response ? (
                    <Quote
                      by="Фирмата:"
                      tone="warning"
                      className="mt-2 sm:ml-[6.25rem]"
                    >
                      {claim.response}
                    </Quote>
                  ) : null}
                </li>
              ))}
              {view.receipts.map((item, _, receipts) => {
                // The reversal row only cancels the original out: the client sees the original struck through instead.
                if (item.correctionOfId && Number(item.amount) < 0) return null;
                // The record in force: a payment nobody corrected, or the corrected amount that replaced it.
                const corrected = receipts.some(
                  (other) => other.correctionOfId === item.id,
                );
                const replaced =
                  corrected &&
                  receipts.some(
                    (other) =>
                      other.correctionOfId === item.id &&
                      Number(other.amount) > 0,
                  );
                const row = (
                  <Entry
                    date={formatDay(item.receivedOn)}
                    title={receiptLabel(item, view.installments)}
                    sub={[
                      offerOf(item.offerId),
                      methodLabels[item.method] ?? item.method,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    amount={
                      <span
                        className={cn(
                          corrected && "text-muted-foreground line-through",
                        )}
                      >
                        {formatCents(cents(item.amount), item.currency)}
                      </span>
                    }
                    badge={
                      item.dispute?.status === "open" ? (
                        <Badge variant="danger-soft">Оспорено</Badge>
                      ) : corrected ? (
                        <Badge variant="secondary">
                          {replaced ? "Коригирано" : "Анулирано"}
                        </Badge>
                      ) : null
                    }
                  />
                );
                const canDispute =
                  canAct &&
                  Number(item.amount) > 0 &&
                  item.dispute?.status !== "open" &&
                  !corrected;
                return (
                  <li key={item.id} className="py-3">
                    {canDispute ? (
                      <DisputeReceiptRow
                        row={row}
                        portalPublicId={portalPublicId}
                        receiptId={item.id}
                      />
                    ) : (
                      row
                    )}
                    {item.dispute?.status === "open" ? (
                      <Quote
                        by="Оспорено от вас:"
                        tone="danger"
                        className="mt-2 sm:ml-[6.25rem]"
                      >
                        {item.dispute.reason}
                      </Quote>
                    ) : item.dispute?.status === "resolved" ? (
                      <Quote by="Фирмата:" className="mt-2 sm:ml-[6.25rem]">
                        {item.dispute.resolution}
                      </Quote>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="rounded-3xl bg-card px-5 py-4 text-sm text-muted-foreground">
              Още няма записани плащания.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
