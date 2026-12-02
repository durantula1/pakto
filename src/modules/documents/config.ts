/** One file at most (Caddy takes 20 MB per request) and the whole company's store. */
export const DOCUMENT_MAX_BYTES = 19 * 1024 * 1024;
export const ORGANIZATION_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;
export const DOCUMENT_BUCKET = "project-documents" as const;

/** Extensions a case file may have, with the type the browser is told. Anything else is refused. */
export const documentTypes: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  rtf: "application/rtf",
  txt: "text/plain",
  eml: "message/rfc822",
  msg: "application/vnd.ms-outlook",
  p7s: "application/pkcs7-signature",
  zip: "application/zip",
};

export const acceptAttribute = Object.keys(documentTypes).map((extension) => `.${extension}`).join(",");

/** Shown in the browser; everything else downloads. */
export const inlineTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"]);

/** Folders a new case starts with; any folder can be added, and an empty one stays visible only here. */
export const defaultFolders = {
  legal: ["Искове и жалби", "Доказателства", "Протоколи", "Решения и определения", "Кореспонденция", "От клиента"],
  general: ["Договори", "Снимки", "Документи", "От клиента"],
};

export const CLIENT_FOLDER = "От клиента";

export function extensionOf(name: string) {
  return name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "";
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2).replace(".", ",")} GB`;
}
