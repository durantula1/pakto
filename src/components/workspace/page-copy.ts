import type { Terms } from "@/lib/terms";

/** Page titles, with a subtitle only where it says something the title and menu do not. */
export const workspacePageCopy: Record<
  WorkspacePage,
  { title: string; description?: string }
> = {
  admin: {
    title: "Админ",
    description: "Твоите профили, фирми и тестове не се броят.",
  },
  catalog: {
    title: "Каталог и шаблони",
    description: "Услуги, материали и шаблони за офертите.",
  },
  guide: {
    title: "Как работи Pakto",
  },
  dashboard: {
    title: "Какво изисква внимание",
  },
  projects: {
    title: "Проекти",
  },
  tasks: {
    title: "Задачи",
  },
  work: {
    title: "Етапи",
    description: "Неприключените етапи, най-спешните първи.",
  },
  clients: {
    title: "Клиенти",
  },
  offers: {
    title: "Оферти",
  },
  notifications: {
    title: "Известия",
  },
  calendar: {
    title: "Календар",
  },
  fees: {
    title: "Хонорари",
  },
  team: {
    title: "Екип",
  },
  finance: {
    title: "Плащания",
  },
  settings: {
    title: "Настройки",
  },
  newProject: {
    title: "Нов проект",
  },
  newOffer: {
    title: "Нова оферта",
  },
  requests: {
    title: "Заявки за функции",
    description:
      "Тук фирмата ти заявява какво липсва в Pakto и следи докъде е стигнало. Всички в екипа виждат заявките, за да не пишете едно и също два пъти.",
  },
  adminRequests: {
    title: "Заявки за функции",
    description: "Всички заявки от всички фирми.",
  },
  adminSurvey: {
    title: "Празнична анкета",
    description:
      "Доволни ли са хората и какво искат да подобрим. Твоите собствени отговори не се броят.",
  },
  adminOutreach: {
    title: "Кампания",
    description:
      "Писмата до адвокатите: пускане, дневен лимит и кой е отговорил.",
  },
  importCases: {
    title: "Внеси дела от таблица",
    description:
      "Качи Excel или CSV с текущите си дела. Преди да внесем каквото и да е, ще видиш всеки ред. На клиентите не се изпраща нищо.",
  },
  newChange: {
    title: "Нова промяна",
    description:
      "Допълнителна работа, намаление или нов срок по одобрена оферта.",
  },
};

export type WorkspacePage =
  | "admin"
  | "catalog"
  | "fees"
  | "guide"
  | "dashboard"
  | "projects"
  | "tasks"
  | "work"
  | "clients"
  | "offers"
  | "notifications"
  | "calendar"
  | "team"
  | "finance"
  | "settings"
  | "newProject"
  | "newOffer"
  | "newChange"
  | "importCases"
  | "requests"
  | "adminRequests"
  | "adminSurvey"
  | "adminOutreach";

/** The titles that change with the firm's words (src/lib/terms.ts); the rest stay as above. */
export function pageCopyFor(page: WorkspacePage, terms: Terms) {
  const copy = workspacePageCopy[page];
  if (terms.project === "Проект") return copy;
  const titles: Partial<
    Record<WorkspacePage, { title: string; description?: string }>
  > = {
    projects: { title: terms.projects },
    offers: {
      title: terms.offers,
      description:
        "Предложенията за хонорар и допълненията към тях. Клиентът ги приема с код от имейла.",
    },
    newProject: { title: terms.newProject },
    requests: {
      title: "Заявки за функции",
      description:
        "Тук кантората ти заявява какво липсва в Pakto и следи докъде е стигнало. Всички в екипа виждат заявките, за да не пишете едно и също два пъти.",
    },
    newOffer: { title: "Ново предложение за хонорар" },
    newChange: {
      title: terms.newChange,
      description:
        "Допълнителен хонорар за нова инстанция, нова задача или промяна в уговореното.",
    },
    catalog: {
      title: "Шаблони",
      description: "Шаблони за предложенията за хонорар.",
    },
  };
  return titles[page] ?? copy;
}
