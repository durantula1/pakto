/** What a phone or a computer can be told about; read by the server and the browser. */
export const pushKinds = {
  act: { label: "Нов акт", detail: "Когато съдът публикува акт по твое дело." },
  hearing: {
    label: "Заседания",
    detail: "Ново, преместено или отменено заседание.",
  },
  deadline: {
    label: "Срокове",
    detail: "Заедно с напомнянията, които си избрал за срока.",
  },
  client: {
    label: "Клиентът",
    detail: "Когато пише, изпрати документ или потвърди хонорар.",
  },
} as const;

export type PushKind = keyof typeof pushKinds;
export const pushKindIds = Object.keys(pushKinds) as PushKind[];

/** Staff notices that also go to the phone. The text on a locked screen never names a client. */
export const pushEvents: Record<string, { kind: PushKind; title?: string }> = {
  epep_act: { kind: "act" },
  epep_hearing: { kind: "hearing" },
  client_message: { kind: "client", title: "Клиент ти писа" },
  client_document_uploaded: {
    kind: "client",
    title: "Клиент изпрати документ",
  },
  client_fees_confirmed: { kind: "client", title: "Клиент потвърди хонорар" },
  costs_reminder: { kind: "deadline" },
};
