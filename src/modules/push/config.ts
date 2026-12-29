/** What a phone or a computer can be told about; read by the server and the browser. */
export const pushKinds = {
  today: {
    label: "„Днес“ в 7:30",
    detail: "Колко заседания, срещи и срокове имаш днес. В празен ден не идва.",
  },
  agenda: {
    label: "Предстоящо заседание или среща",
    detail: "Заедно с напомнянията, избрани за събитието.",
  },
  act: { label: "Нов акт", detail: "Когато съдът публикува акт по твое дело." },
  hearing: {
    label: "Промени в заседания",
    detail: "Ново, преместено или отменено заседание.",
  },
  deadline: {
    label: "Срокове",
    detail: "Заедно с напомнянията, които си избрал за срока.",
  },
  client: {
    label: "Клиентът",
    detail: "Когато изпрати документ или потвърди хонорар.",
  },
} as const;

export type PushKind = keyof typeof pushKinds;
export const pushKindIds = Object.keys(pushKinds) as PushKind[];

/** Kinds added after the first devices were saved: a device that hears about deadlines gets them once. */
export const laterPushKinds: PushKind[] = ["today", "agenda"];

/** Staff notices that also go to the phone. The text on a locked screen never names a client. */
export const pushEvents: Record<string, { kind: PushKind; title?: string }> = {
  epep_act: { kind: "act" },
  epep_hearing: { kind: "hearing" },
  client_document_uploaded: {
    kind: "client",
    title: "Клиент изпрати документ",
  },
  client_fees_confirmed: { kind: "client", title: "Клиент потвърди хонорар" },
  costs_reminder: { kind: "deadline" },
};
