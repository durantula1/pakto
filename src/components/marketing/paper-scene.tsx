"use client";

import { useEffect, useRef, type ReactNode } from "react";

import type { SceneKind } from "./paper-layouts";
import type { Paper } from "./paper3d";

/*
 * Puts a 3D paper scene behind a section. The code loads only when the page is idle and the section is
 * near; it draws only while on screen. With reduced motion, data saver or no WebGL2 nothing loads and the
 * section keeps its plain look.
 */

const allowed = () =>
  "WebGL2RenderingContext" in window &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

const whenIdle = (run: () => void) => {
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(run, { timeout: 1500 })
      : setTimeout(run, 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};

export function PaperScene({
  kind,
  on = false,
}: {
  kind: SceneKind;
  /** "hero" only: the sheets gather. */
  on?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paper = useRef<Paper | null>(null);
  const gathered = useRef(on);

  useEffect(() => {
    gathered.current = on;
    if (kind === "hero") paper.current?.progress(on ? 1 : 0);
  }, [kind, on]);

  useEffect(() => {
    const canvas = ref.current;
    const section = canvas?.closest<HTMLElement>("[data-scene]");
    if (!canvas || !section) return;
    if (!allowed()) return section.setAttribute("data-flat", "");
    let gone = false;
    let loading = false;
    let seen = false;
    let kicked = false;
    let wasHit = false;
    const raised: number[] = [];

    const follow = () => {
      const scene = paper.current;
      if (!scene || !seen) return;
      const box = section.getBoundingClientRect();
      const travel = Math.max(1, box.height - innerHeight);
      const clamp = (value: number) => Math.max(0, Math.min(1, value));
      if (kind === "hero" || kind === "law-hero")
        scene.scroll(Math.max(0, -box.top) / innerHeight);
      if (kind === "close")
        scene.progress(box.top < innerHeight * 0.55 ? 1 : 0);
      if (kind === "projects")
        scene.progress(
          clamp(
            (innerHeight * 0.75 - box.top) /
              (innerHeight * (innerWidth < 768 ? 1.1 : 0.85)),
          ) * (kicked ? 0.6 : 1),
        );
      if (kind === "prices") {
        // It plays by itself, once the dominoes are well in view, and again on the next visit from above.
        const { top, height } = canvas.getBoundingClientRect();
        const middle =
          height > innerHeight ? box.top + innerHeight * 0.5 : top + height / 2;
        const hit = middle < innerHeight * 0.72;
        scene.progress(hit ? 1 : 0, !hit);
        if (hit !== wasHit) {
          wasHit = hit;
          section.dispatchEvent(new CustomEvent("paper-hit", { detail: hit }));
        }
      }
      if (kind === "said") {
        // It starts just before the section locks and ends just before it lets go: no scroll without a change.
        const p = clamp((innerHeight * 0.15 - box.top) / (travel * 0.92));
        scene.progress(p);
        section.toggleAttribute("data-filed", p > 0.8);
      }
      if (kind === "law-days") {
        // Three weeks pass quickly, the last days slowly. Leaf N starts to leave at day N and is gone two days later.
        const p = clamp((innerHeight * 0.1 - box.top) / (travel * 0.94));
        const day = p < 0.4 ? p * 52.5 : 21 + ((p - 0.4) / 0.6) * 10.5;
        scene.progress(1 - day / 32);
        section.dataset.step = String(
          day > 29.4 ? 4 : day > 28.4 ? 3 : day > 22.4 ? 2 : 1,
        );
      }
    };
    // From the page to the scene: "paper-kick" throws the sheets up, "paper-raise" puts an offer back up.
    const kick = () => {
      kicked = true;
      follow();
      setTimeout(() => {
        kicked = false;
        follow();
      }, 420);
    };
    const raise = (event: Event) => {
      raised.push((event as CustomEvent<number>).detail);
      raised.forEach((slot) => paper.current?.raise(slot));
    };
    section.addEventListener("paper-kick", kick);
    section.addEventListener("paper-raise", raise);
    const point = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !seen) return;
      const box = canvas.getBoundingClientRect();
      paper.current?.pointer(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      );
    };
    const load = () => {
      if (loading) return;
      loading = true;
      whenIdle(async () => {
        if (gone) return;
        const { mountScene } = await import("./paper-layouts");
        if (gone) return;
        const scene = await mountScene(kind, canvas);
        if (gone) return scene?.destroy();
        paper.current = scene;
        if (!scene) return section.setAttribute("data-flat", "");
        if (kind === "hero") scene.progress(gathered.current ? 1 : 0, true);
        if (kind === "law-hero") scene.progress(1, true);
        if (kind === "law-hero") scene.progress(0);
        raised.forEach((slot) => scene.raise(slot));
        follow();
        scene.run(seen && !document.hidden);
        canvas.classList.add("in");
      });
    };

    const near = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && load(),
      { rootMargin: "80% 0px" },
    );
    const inView = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      follow();
      paper.current?.run(seen && !document.hidden);
    });
    const visibility = () => paper.current?.run(seen && !document.hidden);
    near.observe(section);
    inView.observe(canvas);
    addEventListener("scroll", follow, { passive: true });
    addEventListener("pointermove", point, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      gone = true;
      near.disconnect();
      inView.disconnect();
      section.removeEventListener("paper-kick", kick);
      section.removeEventListener("paper-raise", raise);
      removeEventListener("scroll", follow);
      removeEventListener("pointermove", point);
      document.removeEventListener("visibilitychange", visibility);
      paper.current?.destroy();
      paper.current = null;
    };
  }, [kind]);

  return <canvas ref={ref} className="paper3d" aria-hidden="true" />;
}

/** Leans its content toward the pointer, a few degrees, on devices with a mouse. */
export function Lean({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      !matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)")
        .matches
    )
      return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (scrollY > innerHeight) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = event.clientX / innerWidth - 0.5;
        const y = event.clientY / innerHeight - 0.5;
        node.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
        node.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
      });
    };
    addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", move);
    };
  }, []);
  return (
    <div ref={ref} className="lean">
      {children}
    </div>
  );
}
