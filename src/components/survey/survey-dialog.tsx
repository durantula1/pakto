"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { XIcon } from "lucide-react";
import {
  ToggleButton,
  ToggleButtonGroup,
  type Key,
} from "react-aria-components";

import { CheckTree } from "@/components/survey/check-tree";
import { Sleigh } from "@/components/survey/sleigh";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  answerSurveyAction,
  dismissSurveyAction,
} from "@/modules/survey/actions";
import { areasFor, COMMENT_MAX, ratingLabels } from "@/modules/survey/config";

/** Firms are addressed with "ти", law firms with "Вие"; neither sees the other's words. */
const copy = {
  general: {
    wish: "Пожелаваме ти спокойни дни с близките, а през новата година клиенти, които казват „да“ и плащат навреме.",
    rating: "Колко добре ти върши работа Pakto?",
    missing: "Избери оценка, за да изпратиш отговора.",
    placeholder: "Какво те бави или ти липсва?",
    note: "Отговора ти вижда само екипът на Pakto.",
    thanks: "Благодарим ти!",
    received: "Получихме отговора ти и ще го прочетем лично.",
  },
  legal: {
    wish: "Пожелаваме Ви спокойни дни с близките, а през новата година нито един срок да не Ви изненада.",
    rating: "Колко добре Ви върши работа Pakto?",
    missing: "Изберете оценка, за да изпратите отговора.",
    placeholder: "Какво Ви бави или Ви липсва?",
    note: "Отговора Ви вижда само екипът на Pakto.",
    thanks: "Благодарим Ви!",
    received: "Получихме отговора Ви и ще го прочетем лично.",
  },
};

/** Snow: position across the panel (%), animation delay (s) and size (rem). */
const flakes = [
  [6, -1, 0.25],
  [17, -6.2, 0.375],
  [31, -3.4, 0.25],
  [44, -7.9, 0.25],
  [58, -0.6, 0.375],
  [69, -4.8, 0.25],
  [82, -2.3, 0.25],
  [93, -6.9, 0.375],
] as const;

const HIDDEN_KEY = "survey-hidden";

const optionClassName =
  "cursor-pointer border border-ink bg-card font-medium outline-none select-none transition-colors hover:bg-blue-tint data-selected:border-blue data-selected:bg-blue data-selected:text-white data-selected:hover:bg-blue focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * The holiday survey: a wish, a rating from 1 to 5 that lights up the tree, and what to improve. Opens at every visit
 * until the person answers; the X, a tap outside or Esc only hide it for this visit (the X is also counted).
 */
export function SurveyDialog({ legal }: { legal: boolean }) {
  const text = legal ? copy.legal : copy.general;
  const [open, setOpen] = useState(true);
  const [rating, setRating] = useState(0);
  const [areas, setAreas] = useState<Set<Key>>(new Set());
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();
  const started = rating > 0 || areas.size > 0 || comment.trim() !== "";

  // Hidden by a stray tap outside or Esc: gone for this visit (also after a reload), back at the next one.
  const hiddenBefore = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(HIDDEN_KEY) !== null,
    () => false,
  );

  /** The X: gone for this visit and counted as "closed" in the admin, but it comes back at the next visit. */
  function close() {
    hide();
    if (!sent) void dismissSurveyAction().catch(() => {});
  }

  function hide() {
    setOpen(false);
    sessionStorage.setItem(HIDDEN_KEY, "1");
  }

  function send() {
    if (!rating) {
      setError(text.missing);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await answerSurveyAction({
        rating,
        areas: [...areas].map(String),
        comment,
      }).catch(() => ({
        error: "Няма връзка. Отговорът не е изпратен.",
      }));
      if (result.error) setError(result.error);
      else setSent(true);
    });
  }

  return (
    <Dialog
      isOpen={open && !hiddenBefore}
      onOpenChange={(next) => (next ? setOpen(true) : hide())}
      // A stray tap outside must not throw away an answer that is already started.
      isDismissable={(!started || sent) && !pending}
      isKeyboardDismissDisabled={(started && !sent) || pending}
      showCloseButton={false}
      className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-3xl"
    >
      <div className="grid sm:min-h-[33rem] sm:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="relative isolate flex flex-col gap-4 overflow-hidden bg-blue p-5 pb-0 text-white sm:justify-between sm:gap-6 sm:p-7 sm:pb-0">
          {flakes.map(([left, delay, size]) => (
            <span
              key={left}
              aria-hidden
              className="survey-flake absolute top-0 -z-10 bg-white/45 motion-reduce:hidden"
              style={{
                left: `${left}%`,
                width: `${size}rem`,
                height: `${size}rem`,
                animationDelay: `${delay}s`,
              }}
            />
          ))}
          <div>
            <DialogTitle className="pr-9 text-[1.625rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance sm:pr-0 sm:text-[2rem]">
              Весели празници от Pakto
            </DialogTitle>
            <p className="mt-2.5 text-sm leading-snug sm:mt-4 sm:text-base">
              {text.wish}
            </p>
          </div>
          <div className="flex items-end justify-between gap-5 sm:flex-col sm:items-center sm:gap-5">
            <Sleigh
              away={sent}
              className="mb-4 w-full max-w-[13rem] min-w-0 sm:mb-0 sm:max-w-none"
            />
            <CheckTree
              lit={sent ? 5 : rating}
              className="w-20 shrink-0 sm:w-full sm:max-w-[10.5rem]"
            />
          </div>
          {/* Snow on the ground; on a phone the white form below plays that part. */}
          <div aria-hidden className="-mx-7 -mt-6 h-3 bg-white max-sm:hidden" />
        </div>

        {sent ? (
          <div
            role="status"
            className="flex flex-col items-start justify-center gap-3 p-5 sm:p-10"
          >
            <p className="text-3xl leading-none font-extrabold tracking-[-0.03em]">
              {text.thanks}
            </p>
            <p className="max-w-[24rem] text-base text-muted-foreground">
              {text.received}
            </p>
            <Button autoFocus className="mt-3 h-11 px-5" onPress={close}>
              Към Pakto
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-5 sm:p-7">
            <div className="flex flex-col gap-3">
              <p
                id="survey-rating"
                className="text-base leading-snug font-bold sm:pr-8"
              >
                {text.rating}
              </p>
              <ToggleButtonGroup
                aria-labelledby="survey-rating"
                selectionMode="single"
                disallowEmptySelection
                isDisabled={pending}
                selectedKeys={rating ? [String(rating)] : []}
                onSelectionChange={(keys) => {
                  setRating(Number([...keys][0] ?? 0));
                  setError(null);
                }}
                className="grid grid-cols-5"
              >
                {ratingLabels.map((label, index) => (
                  <ToggleButton
                    key={label}
                    id={String(index + 1)}
                    className={`${optionClassName} h-12 text-[0.8125rem] not-first:-ml-px data-selected:z-[1] sm:text-sm`}
                  >
                    {label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </div>

            <div className="flex flex-1 flex-col gap-3">
              <p id="survey-areas" className="text-base leading-snug font-bold">
                Какво да подобрим?
              </p>
              <ToggleButtonGroup
                aria-labelledby="survey-areas"
                selectionMode="multiple"
                isDisabled={pending}
                selectedKeys={areas}
                onSelectionChange={setAreas}
                className="flex flex-wrap gap-2"
              >
                {Object.entries(areasFor(legal)).map(([key, label]) => (
                  <ToggleButton
                    key={key}
                    id={key}
                    className={`${optionClassName} h-10 px-3 text-sm sm:h-9`}
                  >
                    {label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <Textarea
                aria-labelledby="survey-areas"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={COMMENT_MAX}
                disabled={pending}
                placeholder={text.placeholder}
                className="max-h-40 min-h-24 sm:max-h-none sm:flex-1"
              />
            </div>

            <div className="mt-auto flex flex-col gap-3">
              {error ? (
                <p role="alert" className="text-sm font-medium text-late">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-center sm:justify-between">
                <Button
                  className="h-11 px-6"
                  isDisabled={pending}
                  onPress={send}
                >
                  {pending ? "Изпращаме…" : "Изпрати"}
                </Button>
                <p className="text-xs text-muted-foreground">{text.note}</p>
              </div>
            </div>
          </div>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Затвори"
        isDisabled={pending}
        onPress={close}
        className="absolute top-2 right-2 size-10 max-sm:text-white max-sm:hover:bg-white/15 max-sm:hover:text-white"
      >
        <XIcon />
      </Button>
    </Dialog>
  );
}
