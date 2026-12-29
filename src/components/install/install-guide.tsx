"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";

import {
  installPlatforms,
  installSteps,
  type InstallPlatform,
} from "@/components/install/steps";
import { cn } from "@/lib/utils";

const never = () => () => {};
const isAndroid = () => /Android/.test(navigator.userAgent);

/**
 * The clip and its steps side by side. The step on screen is marked while the clip plays, and a tap on a step
 * shows it. It starts on the visitor's own phone. Nothing downloads until the section is near the screen; under
 * reduced motion the clip waits for a tap.
 */
export function InstallGuide({
  voice,
  legal,
  large = false,
}: {
  voice: "formal" | "informal";
  /** A law firm: its own screens in the clip, and the notifications as a last step. */
  legal: boolean;
  /** The bigger type of the public pages. */
  large?: boolean;
}) {
  const android = useSyncExternalStore(never, isAndroid, () => false);
  const [picked, setPicked] = useState<InstallPlatform | null>(null);
  const platform = picked ?? (android ? "android" : "iphone");
  const steps = installSteps(platform, voice, legal);

  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  // A pause by hand holds until the visitor plays again; scrolling away and back does not undo it.
  const wanted = useRef(true);
  const inView = useRef(false);
  /** Where to continue once the clip is ready: a step tapped before that, or on the other platform. */
  const jump = useRef<number | null>(null);

  const play = () => {
    // A refusal (Low Power Mode, data saver) leaves the "play" button on the poster.
    video.current?.play().catch(() => {});
  };

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      wanted.current = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) setNear(true);
        inView.current = entry.intersectionRatio >= 0.4;
        if (inView.current && wanted.current) play();
        else node.pause();
      },
      { rootMargin: "300px 0px", threshold: [0, 0.4, 0.6] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // With preload="none" a new source loads only when asked to play.
  useEffect(() => {
    if (near && inView.current && wanted.current) play();
  }, [near, platform]);

  function ready() {
    const node = video.current;
    if (!node) return;
    if (jump.current !== null) {
      node.currentTime = jump.current;
      jump.current = null;
    }
    if (inView.current && wanted.current) play();
  }

  function show(index: number) {
    const node = video.current;
    if (!node) return;
    wanted.current = true;
    setActive(index);
    setNear(true);
    if (node.readyState >= 1) node.currentTime = steps[index]!.at;
    else jump.current = steps[index]!.at;
    // On a phone the clip is above the steps: bring it back when it has scrolled away.
    const { top, bottom } = node.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight)
      node.scrollIntoView({ block: "center" });
    play();
  }

  function toggle() {
    const node = video.current;
    if (!node) return;
    wanted.current = node.paused;
    if (node.paused) play();
    else node.pause();
  }

  const name = `/video/pakto-install-${legal ? "legal" : "general"}-${platform}`;

  return (
    <div
      className={cn(
        "grid items-start md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]",
        large ? "gap-x-14 gap-y-8 lg:gap-x-20" : "gap-x-8 gap-y-5",
      )}
    >
      <div className="relative mx-auto w-full max-w-md border border-ink md:mx-0">
        <video
          ref={video}
          className="block aspect-[4/5] w-full bg-blue"
          poster={near ? `${name}.jpg` : undefined}
          src={near ? `${name}.mp4` : undefined}
          muted
          loop
          playsInline
          preload="none"
          aria-label={`Видео без звук със стъпките за ${platform === "iphone" ? "iPhone" : "Android"}. Същите стъпки са описани в текста.`}
          onLoadedMetadata={ready}
          onCanPlay={ready}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            const now = event.currentTarget.currentTime;
            if (event.currentTarget.paused && !now) return;
            setActive(
              Math.max(
                0,
                steps.filter((step) => now >= step.at - 0.05).length - 1,
              ),
            );
          }}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Спри видеото" : "Пусни видеото"}
          className={cn(
            "absolute grid place-items-center border border-ink bg-white text-ink outline-none hover:bg-ink hover:text-white focus-visible:ring-[3px] focus-visible:ring-blue",
            playing
              ? "right-3 bottom-3 size-11"
              : "top-1/2 left-1/2 size-16 -translate-x-1/2 -translate-y-1/2",
          )}
        >
          {playing ? (
            <Pause className="size-4" />
          ) : (
            <Play className="ml-0.5 size-6" />
          )}
        </button>
      </div>

      <div className="min-w-0 max-md:order-first max-md:contents">
        <div
          role="group"
          aria-label="Вид телефон"
          className={cn(
            "grid grid-cols-2 border border-ink max-md:order-first",
            large ? "text-lg" : "text-sm",
          )}
        >
          {installPlatforms.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={platform === id}
              onClick={() => {
                if (platform === id) return;
                setPicked(id);
                setActive(null);
              }}
              className={cn(
                "min-h-12 font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-blue focus-visible:ring-inset",
                platform === id
                  ? "bg-ink text-paper"
                  : "bg-white hover:bg-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <ol className={cn(large ? "md:mt-6" : "md:mt-3")}>
          {steps.map((step, index) => {
            const on = active === index;
            return (
              <li
                key={step.title}
                className="border-b border-ink/20 last:border-b-0"
              >
                <button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => show(index)}
                  className={cn(
                    "group grid w-full grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-blue",
                    large ? "py-4" : "py-3",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-9 place-items-center border border-ink font-semibold tabular-nums transition-colors",
                      on
                        ? "border-blue bg-blue text-white"
                        : "bg-white group-hover:bg-ink group-hover:text-white",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 pt-1">
                    <span
                      className={cn(
                        "block leading-snug font-semibold",
                        large ? "text-xl tracking-tight" : "text-base",
                      )}
                    >
                      {step.title}
                    </span>
                    {step.text ? (
                      <span
                        className={cn(
                          "mt-1 block text-[#52524d]",
                          large ? "text-base" : "text-sm",
                        )}
                      >
                        {step.text}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
