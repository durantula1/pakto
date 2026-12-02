import type { Vertical } from "@/db/schema";

/**
 * The words the app uses for its main records, per firm type. Whole phrases, not single words,
 * because Bulgarian changes gender and form: "Нов проект" but "Ново дело".
 * Only the staff app and the client portal of a law firm read the legal set; every other firm sees
 * exactly the words it saw before.
 */
export type Terms = {
  project: string;
  projects: string;
  projectLower: string;
  projectsLower: string;
  /** "по проектите" / "по делата" */
  projectsDative: string;
  newProject: string;
  /** "Името на проекта" / "Името на делото" */
  projectGenitive: string;
  offer: string;
  offers: string;
  offerLower: string;
  newOffer: string;
  change: string;
  newChange: string;
  finance: string;
  client: string;
  clients: string;
};

const general: Terms = {
  project: "Проект",
  projects: "Проекти",
  projectLower: "проект",
  projectsLower: "проекти",
  projectsDative: "проектите",
  newProject: "Нов проект",
  projectGenitive: "проекта",
  offer: "Оферта",
  offers: "Оферти",
  offerLower: "оферта",
  newOffer: "Нова оферта",
  change: "Промяна",
  newChange: "Нова промяна",
  finance: "Плащания",
  client: "Клиент",
  clients: "Клиенти",
};

const legal: Terms = {
  project: "Дело",
  projects: "Дела",
  projectLower: "дело",
  projectsLower: "дела",
  projectsDative: "делата",
  newProject: "Ново дело",
  projectGenitive: "делото",
  offer: "Предложение за хонорар",
  offers: "Хонорари",
  offerLower: "предложение за хонорар",
  newOffer: "Ново предложение",
  change: "Допълнение",
  newChange: "Ново допълнение",
  finance: "Плащания",
  client: "Клиент",
  clients: "Клиенти",
};

export function termsFor(vertical: Vertical | null | undefined): Terms {
  return vertical === "legal" ? legal : general;
}

/** Breadcrumb and page-title overrides for a law firm, keyed by path; the rest keeps its label. */
export function pathLabelsFor(
  vertical: Vertical | null | undefined,
): Record<string, string> {
  if (vertical !== "legal") return {};
  return {
    "/app/projects": legal.projects,
    "/app/projects/new": legal.newProject,
    "/app/offers": legal.offers,
    "/app/offers/new": legal.newOffer,
    "/app/offers/changes/new": legal.newChange,
    "/app/finance": "Плащания",
    "/app/settings/organization": "Кантора",
    "/app/fees": "Хонорари",
  };
}
