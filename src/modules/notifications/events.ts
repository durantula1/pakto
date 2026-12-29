/** Staff events that can also arrive by email, with the default for people who never changed the setting. */
export const emailEvents = {
  decision_approved: {
    label: "Клиентът одобри оферта или промяна",
    group: "decisions",
    emailByDefault: true,
  },
  decision_changes_requested: {
    label: "Клиентът поиска промяна",
    group: "decisions",
    emailByDefault: true,
  },
  decision_declined: {
    label: "Клиентът отказа оферта или промяна",
    group: "decisions",
    emailByDefault: true,
  },
  decision_disputed: {
    label: "Клиентът оспори решение",
    group: "decisions",
    emailByDefault: true,
  },
  agreement_recorded: {
    label: "Колега отбеляза оферта или промяна като договорена",
    group: "decisions",
    emailByDefault: false,
  },
  client_message: {
    label: "Въпрос от клиента",
    group: "activity",
    emailByDefault: true,
  },
  revision_viewed: {
    label: "Клиентът отвори оферта или промяна",
    group: "activity",
    emailByDefault: false,
  },
  revision_expired: {
    label: "Изтекла оферта или промяна",
    group: "deadlines",
    emailByDefault: true,
  },
  payment_disputed: {
    label: "Клиентът оспори плащане",
    group: "deadlines",
    emailByDefault: true,
  },
  payment_claimed: {
    label: "Клиентът отбеляза плащане",
    group: "deadlines",
    emailByDefault: true,
  },
  acceptance_accepted: {
    label: "Клиентът прие работата",
    group: "decisions",
    emailByDefault: true,
  },
  acceptance_issues: {
    label: "Клиентът има забележки по работата",
    group: "decisions",
    emailByDefault: true,
  },
  choice_answered: {
    label: "Клиентът направи избор",
    group: "decisions",
    emailByDefault: true,
  },
  contact_verified: {
    label: "Клиентът потвърди имейла си",
    group: "activity",
    emailByDefault: true,
  },
  // Law firms only: the client's own documents and the fees they confirm.
  client_document_uploaded: {
    label: "Клиентът изпрати документ",
    group: "activity",
    emailByDefault: true,
  },
  client_fees_confirmed: {
    label: "Клиентът потвърди хонорар",
    group: "fees",
    emailByDefault: true,
  },
  costs_reminder: {
    label: "Утре има заседание, а списъкът на разноските не е направен",
    group: "fees",
    emailByDefault: true,
  },
  registry_change: {
    label: "Промяна във фирма от дело (несъстоятелност, ликвидация, управител)",
    group: "registry",
    emailByDefault: true,
  },
  // Sent by src/modules/feature-requests/notify.ts with its own text, not by the generic staff email.
  feature_request_released: {
    label: "Функция, която фирмата заяви, е пусната",
    group: "pakto",
    emailByDefault: true,
    selfSent: true,
  },
} as const;

export type EmailEventType = keyof typeof emailEvents;

/** How the settings page groups the events, in display order. */
export const emailEventGroups = {
  decisions: {
    title: "Решения на клиента",
    description: "Когато клиентът отговори на оферта или промяна.",
  },
  activity: {
    title: "Клиентът в портала",
    description: "Въпроси и отваряне на оферти.",
  },
  deadlines: {
    title: "Срокове и плащания",
    description: "Неща, които чакат действие от фирмата.",
  },
  fees: {
    title: "Хонорари",
    description: "Потвърден хонорар и списък на разноските.",
  },
  registry: {
    title: "Търговски регистър",
    description:
      "Когато фирма от делата (клиент или страна с ЕИК) влезе в несъстоятелност или ликвидация, или смени управителя.",
  },
  pakto: {
    title: "Заявки за функции",
    description: "Когато функция, която фирмата ти заяви, е пусната.",
  },
} as const;

/** What a law firm can get by email: no offers, stages or payment claims there. */
export const legalEmailEvents: EmailEventType[] = [
  "client_message",
  "client_document_uploaded",
  "contact_verified",
  "client_fees_confirmed",
  "costs_reminder",
  "registry_change",
  "feature_request_released",
];
export const legalGroupDescriptions: Partial<
  Record<keyof typeof emailEventGroups, string>
> = {
  activity: "Въпроси и документи, които клиентът изпраща от личния си линк.",
  pakto: "Когато функция, която кантората ти заяви, е пусната.",
};
