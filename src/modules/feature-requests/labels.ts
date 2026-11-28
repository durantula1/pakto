// Plain module: labels and rules shared by the company pages, the admin page and the notices.

export const featureRequestStatuses = [
  "received",
  "reviewing",
  "planned",
  "in_progress",
  "released",
  "declined",
] as const;
export type FeatureRequestStatus = (typeof featureRequestStatuses)[number];

export const featureRequestModules = [
  "projects",
  "offers",
  "tasks",
  "finance",
  "catalog",
  "portal",
  "other",
] as const;
export type FeatureRequestModule = (typeof featureRequestModules)[number];

export const statusLabels: Record<FeatureRequestStatus, string> = {
  received: "Получена",
  reviewing: "Разглеждаме",
  planned: "Планирана",
  in_progress: "В разработка",
  released: "Пусната",
  declined: "Няма да правим",
};

export const moduleLabels: Record<FeatureRequestModule, string> = {
  projects: "Проекти",
  offers: "Оферти",
  tasks: "Задачи",
  finance: "Финанси",
  catalog: "Каталог",
  portal: "Клиентски портал",
  other: "Друго",
};

/** The path the timeline draws: every step up to "released" (a declined request stops where it was). */
export const statusPath: FeatureRequestStatus[] = [
  "received",
  "reviewing",
  "planned",
  "in_progress",
  "released",
];

export const activeStatuses: FeatureRequestStatus[] = [
  "received",
  "reviewing",
  "planned",
  "in_progress",
];

/** The promise: a planned request is released within a month. */
export const PROMISE_DAYS = 30;

/** Open requests a company may have at once, so the list stays something we can answer. */
export const MAX_OPEN_REQUESTS = 10;

export function requestCode(number: number) {
  return `ЗФ-${String(number).padStart(3, "0")}`;
}

/** Status tag classes in the "Ясно" palette: dashed = new, ink = looking, blue = on its way, green = released. */
export const statusTagClassName: Record<FeatureRequestStatus, string> = {
  received: "border border-dashed border-ink",
  reviewing: "border border-ink",
  planned: "border border-blue bg-blue-tint text-blue",
  in_progress: "border border-blue bg-blue text-white",
  released: "border border-ok bg-ok text-white",
  declined: "border border-late-tint bg-late-tint text-late",
};
