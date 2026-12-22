import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/**
 * Reads the first sheet of an .xlsx file or a .csv file into rows of text, in the browser. Enough for
 * a list of cases: values and shared strings, no formulas or formatting. A CSV saved by Bulgarian
 * Excel is in windows-1251 and separated by ";": both are recognised.
 */
export async function readSpreadsheet(file: File): Promise<string[][]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const rows = zip ? readXlsx(bytes) : readCsv(decodeText(bytes));
  // Trailing empty rows and cells are dropped.
  return rows
    .map((row) => row.map((value) => value.trim()))
    .filter((row) => row.some(Boolean));
}

function decodeText(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

export function readCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.slice(0, clean.indexOf("\n") >>> 0);
  const delimiter = [";", "\t", ","].reduce((best, candidate) =>
    firstLine.split(candidate).length > firstLine.split(best).length
      ? candidate
      : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < clean.length; index++) {
    const char = clean[index]!;
    if (quoted) {
      if (char === '"' && clean[index + 1] === '"') {
        value += '"';
        index++;
      } else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"' && !value) quoted = true;
    else if (char === delimiter) {
      row.push(value);
      value = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[index + 1] === "\n") index++;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else value += char;
  }
  if (value || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
function unescapeXml(text: string) {
  return text.replace(
    /&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi,
    (_, code: string) =>
      code[0] === "#"
        ? String.fromCodePoint(
            code[1]?.toLowerCase() === "x"
              ? parseInt(code.slice(2), 16)
              : Number(code.slice(1)),
          )
        : (entities[code.toLowerCase()] ?? ""),
  );
}

/** The text of all <t> elements inside a piece of XML (a shared string can be split into runs). */
function texts(xml: string) {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => unescapeXml(match[1]!))
    .join("");
}

function columnIndex(reference: string) {
  let index = 0;
  for (const char of reference.replace(/\d+$/, ""))
    index = index * 26 + (char.charCodeAt(0) - 64);
  return index - 1;
}

export function readXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes, {
    filter: (file) =>
      file.name === "xl/workbook.xml" ||
      file.name === "xl/_rels/workbook.xml.rels" ||
      file.name === "xl/sharedStrings.xml" ||
      file.name.startsWith("xl/worksheets/sheet"),
  });
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "");
  const workbook = read("xl/workbook.xml");
  const relations = read("xl/_rels/workbook.xml.rels");
  const firstSheet = /<sheet\b[^>]*r:id="([^"]+)"/.exec(workbook)?.[1];
  const target = firstSheet
    ? (new RegExp(
        `<Relationship\\b[^>]*Id="${firstSheet}"[^>]*Target="([^"]+)"`,
      ).exec(relations)?.[1] ??
      new RegExp(
        `<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${firstSheet}"`,
      ).exec(relations)?.[1])
    : undefined;
  const sheetPath = target
    ? `xl/${target.replace(/^\/?xl\//, "").replace(/^\//, "")}`
    : "xl/worksheets/sheet1.xml";
  const sheet = read(sheetPath) || read("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("Файлът няма лист с данни.");
  const shared = [
    ...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((match) => texts(match[1]!));
  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cellMatch of rowMatch[1]!.matchAll(
      /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attributes = cellMatch[1]!;
      const body = cellMatch[2] ?? "";
      const reference = /\br="([A-Z]+\d+)"/.exec(attributes)?.[1];
      const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      const value =
        type === "s"
          ? (shared[Number(raw)] ?? "")
          : type === "inlineStr"
            ? texts(body)
            : unescapeXml(raw);
      const index = reference ? columnIndex(reference) : row.length;
      while (row.length < index) row.push("");
      row[index] = value;
    }
    rows.push(row);
  }
  return rows;
}

export type SheetCell = string | number | { date: string } | null;

function columnName(index: number) {
  let name = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26))
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
}

const escapeXml = (text: string) =>
  text
    // Control characters are not allowed in XML at all; one would make Excel refuse the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * A one-sheet .xlsx: a bold frozen header with filters, real dates (YYYY-MM-DD in `{ date }`) and numbers with
 * two decimals, so they add up in Excel. Text is written as text, so a value that starts with "=" stays a value.
 */
export function writeXlsx(
  sheetName: string,
  columns: { header: string; width: number }[],
  rows: SheetCell[][],
): Uint8Array {
  const cell = (value: SheetCell, column: number, row: number, style = 0) => {
    const reference = `${columnName(column)}${row}`;
    if (value === null || value === "") return "";
    if (typeof value === "number")
      return `<c r="${reference}" s="2"><v>${value}</v></c>`;
    if (typeof value === "object") {
      // Excel counts days from 30.12.1899.
      const serial =
        (Date.parse(`${value.date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) /
        86_400_000;
      return `<c r="${reference}" s="3"><v>${serial}</v></c>`;
    }
    return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  };
  const line = (values: SheetCell[], row: number, style = 0) =>
    `<row r="${row}">${values.map((value, column) => cell(value, column, row, style)).join("")}</row>`;
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
  const main = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"`;
  const relationships = `xmlns="http://schemas.openxmlformats.org/package/2006/relationships"`;
  const office =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const last = `${columnName(columns.length - 1)}${rows.length + 1}`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships ${relationships}><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook ${main} xmlns:r="${office}"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships ${relationships}><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    // Styles by index: 0 text, 1 header, 2 money, 3 date.
    "xl/styles.xml": `${head}<styleSheet ${main}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${head}<worksheet ${main}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns.map(({ width }, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${line(
      columns.map(({ header }) => header),
      1,
      1,
    )}${rows.map((row, index) => line(row, index + 2)).join("")}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`,
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
    ),
  );
}
