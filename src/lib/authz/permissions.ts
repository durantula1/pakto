export const PERMISSION_KEYS = [
  "projects.create",
  "milestones.manage",
  "offers.edit",
  "changes.draft",
  "documents.send",
  "drafts.view_all",
  "notes.view",
  "payments.record",
  "finance.view",
  "clients.manage",
  "tasks.assign",
  "tasks.view_all",
] as const;

export type Permission = (typeof PERMISSION_KEYS)[number];

export const PERMISSION_GROUPS: {
  label: string;
  items: { key: Permission; label: string; description: string }[];
}[] = [
  {
    label: "Проекти",
    items: [
      {
        key: "projects.create",
        label: "Създава проекти",
        description: "Нови проекти и клиенти.",
      },
      {
        key: "milestones.manage",
        label: "Управлява етапи",
        description: "Отбелязва етапи като започнати или завършени.",
      },
      {
        key: "clients.manage",
        label: "Редактира клиенти",
        description:
          "Името и контактите на клиента във всичките му проекти. Нужен е достъп до всички проекти.",
      },
    ],
  },
  {
    label: "Задачи",
    items: [
      {
        key: "tasks.assign",
        label: "Дава задачи на други",
        description:
          "Назначава и преразпределя задачи. Без това може да си слага задачи само на себе си.",
      },
      {
        key: "tasks.view_all",
        label: "Вижда задачите на всички",
        description:
          "Задачите на колегите в проектите, до които има достъп. Без това вижда само своите.",
      },
    ],
  },
  {
    label: "Оферти",
    items: [
      {
        key: "offers.edit",
        label: "Прави оферти",
        description: "Създава и редактира оферти.",
      },
      {
        key: "changes.draft",
        label: "Подготвя промени",
        description: "Чернови на допълнителна работа по проекта.",
      },
      {
        key: "documents.send",
        label: "Изпраща на клиента",
        description: "Замразява офертата или промяната и я праща за решение.",
      },
      {
        key: "drafts.view_all",
        label: "Вижда чужди чернови",
        description:
          "Без това вижда само своите чернови и изпратените оферти и промени.",
      },
      {
        key: "notes.view",
        label: "Вътрешни бележки",
        description: "Вижда бележките, които клиентът не вижда.",
      },
    ],
  },
  {
    label: "Финанси",
    items: [
      {
        key: "payments.record",
        label: "Записва плащания",
        description: "Отбелязва получени суми и корекции.",
      },
      {
        key: "finance.view",
        label: "Вижда финансите",
        description: "Секция „Плащания“ и месечната справка.",
      },
    ],
  },
];

/** A law firm sees only the rights its own screens use: cases, notes, fees. The others stay stored but hidden. */
export const LEGAL_PERMISSION_GROUPS: typeof PERMISSION_GROUPS = [
  {
    label: "Дела",
    items: [
      {
        key: "projects.create",
        label: "Създава дела",
        description: "Нови дела и клиенти.",
      },
      {
        key: "clients.manage",
        label: "Редактира клиенти",
        description:
          "Името и контактите на клиента във всичките му дела. Нужен е достъп до всички дела.",
      },
      {
        key: "documents.send",
        label: "Дава линк на клиента",
        description: "Праща на клиента личния линк към делото.",
      },
      {
        key: "notes.view",
        label: "Вътрешни бележки",
        description: "Вижда бележките, които клиентът не вижда.",
      },
    ],
  },
  {
    label: "Хонорари",
    items: [
      {
        key: "payments.record",
        label: "Води хонорарите",
        description:
          "Добавя хонорари, отбелязва ги като платени и ги праща на клиента за потвърждение.",
      },
      {
        key: "finance.view",
        label: "Вижда всички хонорари",
        description: "Страницата „Хонорари“ и плащанията по всички дела.",
      },
    ],
  },
];

export const LEGAL_PERMISSION_KEYS: Permission[] =
  LEGAL_PERMISSION_GROUPS.flatMap((group) =>
    group.items.map((item) => item.key),
  );

export const LEGAL_PRESETS: Record<
  string,
  { label: string; description: string; permissions: Permission[] }
> = {
  assistant: {
    label: "Сътрудник",
    description: "Вижда делата, до които има достъп, и вътрешните бележки.",
    permissions: ["notes.view"],
  },
  lawyer: {
    label: "Адвокат",
    description: "Създава дела, дава линк на клиента и води хонорарите.",
    permissions: [
      "projects.create",
      "documents.send",
      "notes.view",
      "payments.record",
      "finance.view",
    ],
  },
};

/** Which preset the rights match, counting only the rights the firm's screens show. */
export function presetIn(
  permissions: readonly Permission[],
  presets: Record<string, { permissions: readonly Permission[] }>,
  keys: readonly Permission[],
) {
  const current = keys.filter((key) => permissions.includes(key)).join();
  for (const [key, preset] of Object.entries(presets)) {
    if (
      keys.filter((item) => preset.permissions.includes(item)).join() ===
      current
    )
      return key;
  }
  return null;
}

export const PRESETS = {
  field: {
    label: "Специалист",
    description: "Подготвя промени и отчита етапи.",
    permissions: ["changes.draft", "milestones.manage"],
  },
  office: {
    label: "Координатор",
    description: "Оферти, изпращане към клиента, финанси.",
    permissions: PERMISSION_KEYS.filter((key) => key !== "payments.record"),
  },
} satisfies Record<
  string,
  { label: string; description: string; permissions: Permission[] }
>;

export type PresetKey = keyof typeof PRESETS;

type Subject = { role: string; permissions: readonly Permission[] };

export function can(subject: Subject, permission: Permission) {
  return subject.role === "owner" || subject.permissions.includes(permission);
}

export function sortPermissions(permissions: readonly Permission[]) {
  return PERMISSION_KEYS.filter((key) => permissions.includes(key));
}

export function presetOf(permissions: readonly Permission[]): PresetKey | null {
  const current = sortPermissions(permissions).join();
  for (const [key, preset] of Object.entries(PRESETS)) {
    if (sortPermissions(preset.permissions).join() === current)
      return key as PresetKey;
  }
  return null;
}

export function roleLabel(subject: Subject, legal = false) {
  if (subject.role === "owner") return "Собственик";
  if (legal) {
    const key = presetIn(
      subject.permissions,
      LEGAL_PRESETS,
      LEGAL_PERMISSION_KEYS,
    );
    return key ? LEGAL_PRESETS[key].label : "По избор";
  }
  const preset = presetOf(subject.permissions);
  return preset ? PRESETS[preset].label : "По избор";
}
