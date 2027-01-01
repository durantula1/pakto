"use client";

import { useEffect } from "react";

/** iOS draws its arrows-and-autofill bar over the bottom of what the visual viewport reports as visible. */
const ACCESSORY_BAR = 64;
/** A keyboard is at least this tall; smaller differences are the browser's own toolbars. */
const MIN_KEYBOARD = 120;

const TEXT_FIELD =
  'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="button"], [type="submit"], [type="hidden"], [type="color"])';

function focusedField() {
  const element = document.activeElement;
  return element instanceof HTMLElement && element.matches(TEXT_FIELD)
    ? element
    : null;
}

/** The nearest thing that scrolls around the field; null means the page itself. */
function scroller(element: HTMLElement) {
  for (
    let node = element.parentElement;
    node && node !== document.body && node !== document.documentElement;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    )
      return node;
  }
  return null;
}

function reveal(field: HTMLElement, viewport: VisualViewport) {
  const rect = field.getBoundingClientRect();
  const top = viewport.offsetTop;
  const room = viewport.height - ACCESSORY_BAR;
  let delta = 0;
  if (field.getAttribute("role") === "combobox") {
    // Near the top, under its label, so the list of results has the rest of the screen.
    delta = rect.top - (top + 56);
  } else if (rect.top < top + 8 || rect.bottom > top + room) {
    delta = rect.top - (top + Math.max(8, (room - rect.height) / 2));
  }
  if (Math.abs(delta) < 8) return;
  const container = scroller(field);
  const scrolled = () => container?.scrollTop ?? window.scrollY;
  const before = scrolled();
  // At once, not smoothly: an open list of results has to be placed again from the new spot.
  if (container) container.scrollBy({ top: delta, behavior: "instant" });
  else window.scrollBy({ top: delta, behavior: "instant" });
  // React Aria places its lists again when the visible area changes, not when the field moves.
  if (Math.abs(scrolled() - before) >= 1)
    viewport.dispatchEvent(new Event("resize"));
}

/**
 * The phone keyboard covers the page instead of resizing it (iOS always, Android Chrome by default).
 * While it is open this marks <html data-keyboard>, publishes the visible area as CSS variables (globals.css
 * fits sheets and dialogs into it) and scrolls the focused field into what is still visible.
 */
export function KeyboardViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    let timer = 0;

    function isOpen() {
      // Zoomed in, less of the page is visible without any keyboard: compare the sizes as if at 100%.
      return (
        root.clientHeight - viewport!.height * viewport!.scale > MIN_KEYBOARD &&
        focusedField() !== null
      );
    }
    function isZoomed() {
      return Math.abs(viewport!.scale - 1) >= 0.05;
    }
    function measure() {
      if (!isOpen()) {
        delete root.dataset.keyboard;
        return false;
      }
      // While the page is zoomed the last sizes stay: following every step of the zoom makes the page jump.
      if (isZoomed()) return false;
      root.style.setProperty(
        "--keyboard-size",
        `${root.clientHeight - viewport!.height}px`,
      );
      root.style.setProperty("--keyboard-top", `${viewport!.offsetTop}px`);
      root.style.setProperty("--keyboard-height", `${viewport!.height}px`);
      root.style.setProperty(
        "--keyboard-bottom",
        `${Math.max(0, root.clientHeight - viewport!.offsetTop - viewport!.height)}px`,
      );
      root.dataset.keyboard = "";
      return true;
    }
    function settle() {
      window.clearTimeout(timer);
      // After the keyboard has slid in and the browser has done its own panning.
      timer = window.setTimeout(() => {
        const field = focusedField();
        if (!measure() || !field) return;
        // The sheet or dialog takes its new size first, then the field is placed inside it.
        requestAnimationFrame(() => reveal(field, viewport!));
      }, 300);
    }
    function onResize() {
      measure();
      settle();
    }

    viewport.addEventListener("resize", onResize);
    viewport.addEventListener("scroll", measure);
    document.addEventListener("focusin", settle);
    document.addEventListener("focusout", settle);
    return () => {
      window.clearTimeout(timer);
      viewport.removeEventListener("resize", onResize);
      viewport.removeEventListener("scroll", measure);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", settle);
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
