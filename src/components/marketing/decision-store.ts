"use client";

import { useSyncExternalStore } from "react";

/** The visitor's own "да" on the hero's sample offer; the receipt and the closing section repeat it. */
export type Decision = {
  at: Date;
  project: string;
  firm: string;
  version: number;
  total: string;
};

let decision: Decision | null = null;
const listeners = new Set<() => void>();

export function setDecision(next: Decision | null) {
  decision = next;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export const useDecision = () =>
  useSyncExternalStore(
    subscribe,
    () => decision,
    () => null,
  );

const two = (n: number) => String(n).padStart(2, "0");
export const clock = (d: Date) =>
  `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
export const day = (d: Date) =>
  `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
