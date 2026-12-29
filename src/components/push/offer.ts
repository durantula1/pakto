export const PUSH_OFFER_EVENT = "pakto:push-offer";

/** Called after a deadline is saved: the moment when a notification on the phone makes sense. `PushOffer` decides whether to ask. */
export function offerPush() {
  window.dispatchEvent(new Event(PUSH_OFFER_EVENT));
}
