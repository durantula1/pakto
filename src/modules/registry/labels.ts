import type { RegistryAlertKind, RegistryStatus } from "@/db/schema";

export const registryStatusLabels: Record<RegistryStatus, string> = {
  active: "Действаща",
  liquidation: "В ликвидация",
  insolvency: "В несъстоятелност",
  deleted: "Заличена",
  unknown: "Няма данни",
};

export const registryAlertLabels: Record<RegistryAlertKind, string> = {
  insolvency: "Несъстоятелност",
  liquidation: "Ликвидация",
  deleted: "Заличаване",
  managers: "Смяна на управлението",
  name: "Ново име",
  seat: "Нов адрес на управление",
  other: "Промяна",
};
