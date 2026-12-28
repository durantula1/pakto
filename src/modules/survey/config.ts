/**
 * The holiday survey of December 2026. Shown once to everyone who was already in Pakto at `SURVEY_SINCE`,
 * until the end of 2 January 2027 (Sofia time); after that it never opens, the answers stay in /app/admin/survey.
 */
export const SURVEY = "holidays-2026";
/** People who joined after this moment are new and are not asked. */
export const SURVEY_SINCE = new Date("2026-12-24T18:00:00+02:00");
/**
 * Asked although they joined later, one by one at Mitko's request. SHA-256 of the lower-case profile email,
 * so that no address sits in the code.
 */
export const SURVEY_ALSO = [
  "4bf18825792a5cf73c1b897f935d5e17df94cdcb1192ee276276e89768b913ef",
];
/** The first moment the survey is over: 3 January 2027, 00:00 in Sofia. */
export const SURVEY_ENDS = new Date("2027-01-03T00:00:00+02:00");

export const surveyIsOpen = (now = new Date()) => now < SURVEY_ENDS;

/** From 1 to 5, in this order. */
export const ratingLabels = [
  "Зле",
  "Слабо",
  "Средно",
  "Добре",
  "Отлично",
] as const;

export const COMMENT_MAX = 2000;

/** What can be improved first. Firms and law firms each see only their own words. */
const generalAreas = {
  offers: "Оферти",
  projects: "Проекти и етапи",
  portal: "Клиентски портал",
  finance: "Плащания",
  tasks: "Задачи",
  catalog: "Каталог",
  phone: "Работа от телефон",
  simpler: "Да е по-просто",
} as const;
const legalAreas = {
  cases: "Дела",
  calendar: "Календар и срокове",
  epep: "Връзка с ЕПЕП",
  documents: "Документи",
  fees: "Хонорари",
  portal: "Портал за клиента",
  phone: "Работа от телефон",
  simpler: "Да е по-просто",
} as const;

export const areasFor = (legal: boolean): Record<string, string> =>
  legal ? legalAreas : generalAreas;
