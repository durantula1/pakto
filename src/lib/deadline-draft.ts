/**
 * A deadline counted on the public calculator and kept in this browser, so that it is offered in "Днес" right after
 * the lawyer signs up or in. It never reaches the server before they save it.
 */
const KEY = "pakto:deadline-draft";
const KEEP_DAYS = 7;

export type DeadlineDraft = {
  title: string;
  due: string;
  notes: string;
  savedAt: number;
};

export function keepDeadlineDraft(draft: Omit<DeadlineDraft, "savedAt">) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...draft, savedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function readDeadlineDraft(): DeadlineDraft | null {
  try {
    const draft = JSON.parse(
      localStorage.getItem(KEY) ?? "null",
    ) as DeadlineDraft | null;
    if (!draft) return null;
    const fresh = Date.now() - draft.savedAt < KEEP_DAYS * 86_400_000;
    if (
      fresh &&
      typeof draft.title === "string" &&
      typeof draft.notes === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(draft.due)
    )
      return draft;
    localStorage.removeItem(KEY);
  } catch {
    /* private mode or a broken value */
  }
  return null;
}

export function dropDeadlineDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to drop */
  }
}
