"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { readSpreadsheet } from "@/lib/spreadsheet";
import { caseKindLabels } from "@/modules/cases/labels";
import {
  checkCaseImportAction,
  importCasesAction,
  type ImportCheck,
  type ImportRow,
} from "@/modules/cases/import-actions";
import { cn } from "@/lib/utils";

type Field = keyof ImportRow;

/** The columns Pakto understands, with the header words that point to each. */
const fields: { key: Field; label: string; hint: string; words: string[] }[] = [
  {
    key: "client",
    label: "Клиент",
    hint: "задължително",
    words: ["клиент", "доверител", "възложител"],
  },
  {
    key: "name",
    label: "Име на делото",
    hint: "иначе клиент и номер",
    words: ["дело", "казус", "предмет", "име", "наименование"],
  },
  {
    key: "caseNumber",
    label: "Номер на делото",
    hint: "например гр.д. 512/2025",
    words: ["номер", "№", "nomer"],
  },
  {
    key: "court",
    label: "Съд",
    hint: "",
    words: ["съд", "орган", "инстанция"],
  },
  {
    key: "kind",
    label: "Вид",
    hint: "гражданско, търговско…",
    words: ["вид", "тип"],
  },
  {
    key: "email",
    label: "Имейл на клиента",
    hint: "",
    words: ["имейл", "email", "e-mail", "поща"],
  },
  {
    key: "phone",
    label: "Телефон на клиента",
    hint: "",
    words: ["телефон", "тел", "gsm", "phone"],
  },
  {
    key: "eik",
    label: "ЕИК на клиента",
    hint: "за фирми",
    words: ["еик", "булстат", "eik"],
  },
  {
    key: "reference",
    label: "Вътрешен номер",
    hint: "твоят номер в кантората",
    words: ["вътрешен", "референ", "папка", "архивен"],
  },
];

const TEMPLATE = [
  "Клиент;Име на делото;Номер на делото;Съд;Вид;Имейл на клиента;Телефон на клиента;ЕИК на клиента;Вътрешен номер",
  "Иван Петров;Петров срещу Енерго АД;гр.д. 512/2025;Районен съд - София;Гражданско;ivan@example.com;0888123456;;2025-014",
  "Строй Инвест ООД;Вземане от Георгиев;т.д. 88/2026;Окръжен съд - Пловдив;Търговско;;;201234567;2026-003",
].join("\r\n");

/** A header cell points to a field when it contains one of the field's words; the more specific field wins. */
function guess(headers: string[]) {
  const mapping: Partial<Record<Field, number>> = {};
  const taken = new Set<number>();
  // Specific fields first, so "Номер на делото" is not taken by "Име на делото".
  const order: Field[] = [
    "eik",
    "email",
    "phone",
    "reference",
    "caseNumber",
    "court",
    "kind",
    "client",
    "name",
  ];
  for (const key of order) {
    const field = fields.find((item) => item.key === key)!;
    const index = headers.findIndex(
      (header, position) =>
        !taken.has(position) &&
        field.words.some((word) => header.toLowerCase().includes(word)),
    );
    if (index >= 0) {
      mapping[key] = index;
      taken.add(index);
    }
  }
  return mapping;
}

export function CaseImport() {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [table, setTable] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<Field, number>>>({});
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [done, setDone] = useState<{ created: number; skipped: number } | null>(
    null,
  );
  const [busy, start] = useTransition();

  const headers = table?.[0] ?? [];
  const body = table?.slice(1) ?? [];
  const rows: ImportRow[] = body.map(
    (row) =>
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          mapping[field.key] === undefined
            ? ""
            : (row[mapping[field.key]!] ?? ""),
        ]),
      ) as ImportRow,
  );

  async function open(file: File | undefined) {
    if (!file) return;
    setCheck(null);
    setDone(null);
    try {
      const parsed = await readSpreadsheet(file);
      if (parsed.length < 2) {
        toast.error("Във файла няма редове с дела.");
        return;
      }
      setFileName(file.name);
      setTable(parsed);
      setMapping(guess(parsed[0]!));
    } catch {
      toast.error(
        "Не успяхме да прочетем файла. Запази го като .xlsx или .csv и опитай пак.",
      );
    }
  }

  function verify() {
    start(async () => {
      const result = await checkCaseImportAction(rows);
      if (result.error) toast.error(result.error);
      else setCheck(result);
    });
  }

  function save() {
    start(async () => {
      const result = await importCasesAction(rows);
      if (result.error) toast.error(result.error);
      else {
        setDone({ created: result.created ?? 0, skipped: result.skipped ?? 0 });
        setCheck(null);
      }
    });
  }

  const counts = check
    ? {
        new: check.rows.filter((row) => row.status === "new").length,
        duplicate: check.rows.filter((row) => row.status === "duplicate")
          .length,
        error: check.rows.filter((row) => row.status === "error").length,
      }
    : null;

  if (done) {
    return (
      <div className="grid max-w-2xl gap-3 border border-ink bg-card p-5">
        <b className="text-2xl tracking-tight">
          {done.created === 1
            ? "Внесено е 1 дело"
            : `Внесени са ${done.created} дела`}
        </b>
        {done.skipped ? (
          <p className="text-muted-foreground">
            {done.skipped}{" "}
            {done.skipped === 1 ? "ред е пропуснат" : "реда са пропуснати"}:
            вече са в Pakto или имат грешка.
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          На клиентите не е изпратено нищо. Когато искаш някой да вижда делото
          си, покани го от делото.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/projects"
            className="inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Към делата
          </Link>
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onPress={() => {
              setDone(null);
              setTable(null);
              setFileName(null);
            }}
          >
            Внеси още
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <section className="grid max-w-2xl gap-3">
        <h2 className="text-xl font-bold tracking-tight">1. Файл</h2>
        <p className="text-sm text-muted-foreground">
          Първият ред са заглавията на колоните. Всеки следващ ред е едно дело.
          Може да ползваш своята таблица такава, каквато е, или нашия образец.
        </p>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="h-11 gap-2"
            onPress={() => input.current?.click()}
          >
            <Upload className="size-4" />{" "}
            {fileName ? "Друг файл" : "Избери файл"}
          </Button>
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${TEMPLATE}`)}`}
            download="pakto-dela-obrazec.csv"
            className="inline-flex h-11 items-center gap-2 border border-ink px-4 text-sm font-medium hover:bg-muted"
          >
            <Download className="size-4" /> Изтегли образец
          </a>
        </div>
        {fileName ? (
          <p className="text-sm">
            {fileName} · {body.length} {body.length === 1 ? "ред" : "реда"}
          </p>
        ) : null}
      </section>

      {table ? (
        <section className="grid max-w-2xl gap-3">
          <h2 className="text-xl font-bold tracking-tight">2. Кое къде е</h2>
          <p className="text-sm text-muted-foreground">
            Познахме колоните по заглавията. Провери и поправи, ако нещо не е
            вярно.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => (
              <label
                key={field.key}
                className="grid gap-1.5 text-sm font-medium"
              >
                <span>
                  {field.label}
                  {field.hint ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {field.hint}
                    </span>
                  ) : null}
                </span>
                <FormSelect
                  aria-label={field.label}
                  value={
                    mapping[field.key] === undefined
                      ? ""
                      : String(mapping[field.key])
                  }
                  onChange={(value) => {
                    setCheck(null);
                    setMapping((current) => {
                      const next = { ...current };
                      if (value === "") delete next[field.key];
                      else next[field.key] = Number(value);
                      return next;
                    });
                  }}
                  className="h-11"
                  options={[
                    { value: "", label: "Няма такава колона" },
                    ...headers.map((header, index) => ({
                      value: String(index),
                      label: header || `Колона ${index + 1}`,
                    })),
                  ]}
                />
              </label>
            ))}
          </div>
          <div>
            <Button
              type="button"
              className="h-11"
              isDisabled={busy || mapping.client === undefined}
              onPress={verify}
            >
              {busy && !check ? "Проверявам…" : "Провери редовете"}
            </Button>
            {mapping.client === undefined ? (
              <p className="mt-2 text-sm text-warn">
                Избери колоната с клиента.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {check && counts ? (
        <section className="grid gap-3">
          <h2 className="text-xl font-bold tracking-tight">3. Преглед</h2>
          <p className="text-sm">
            <b>{counts.new} нови</b>
            {counts.duplicate ? (
              <span className="text-muted-foreground">
                {" "}
                · {counts.duplicate} вече са в Pakto
              </span>
            ) : null}
            {counts.error ? (
              <span className="text-late"> · {counts.error} с грешка</span>
            ) : null}
            <span className="text-muted-foreground">
              . Пропуснатите редове не се внасят.
            </span>
          </p>
          <div className="overflow-x-auto border border-ink">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="border-b border-ink font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
                <tr>
                  <th className="px-3 py-2">Ред</th>
                  <th className="px-3 py-2">Клиент</th>
                  <th className="px-3 py-2">Дело</th>
                  <th className="px-3 py-2">Съд и номер</th>
                  <th className="px-3 py-2">Вид</th>
                  <th className="px-3 py-2">Какво ще стане</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 300).map((row, index) => {
                  const result = check.rows[index];
                  if (!result) return null;
                  return (
                    <tr
                      key={index}
                      className={cn(
                        "border-b last:border-b-0",
                        result.status !== "new" && "text-muted-foreground",
                      )}
                    >
                      <td className="px-3 py-2 font-mono text-xs">
                        {index + 2}
                      </td>
                      <td className="px-3 py-2">
                        {row.client}
                        {result.existingClient && result.status === "new" ? (
                          <span className="block text-xs text-muted-foreground">
                            вече е клиент
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        {row.name ||
                          [row.client, row.caseNumber]
                            .filter(Boolean)
                            .join(" · ")}
                      </td>
                      <td className="px-3 py-2">
                        {[row.caseNumber, row.court]
                          .filter(Boolean)
                          .join(" · ")}
                      </td>
                      <td className="px-3 py-2">
                        {caseKindLabels[result.kind]}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2",
                          result.status === "error" && "text-late",
                          result.status === "new" && "text-ok",
                        )}
                      >
                        {result.status === "new" ? "Ново дело" : result.message}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > 300 ? (
            <p className="text-sm text-muted-foreground">
              Показани са първите 300 реда. Внасят се всички.
            </p>
          ) : null}
          <div>
            <Button
              type="button"
              className="h-11"
              isDisabled={busy || !counts.new}
              onPress={save}
            >
              {busy
                ? "Внасям…"
                : `Внеси ${counts.new} ${counts.new === 1 ? "дело" : "дела"}`}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
