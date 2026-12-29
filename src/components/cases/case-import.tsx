"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { SearchSelect } from "@/components/ui/search-select";
import { SuggestInput } from "@/components/ui/suggest-input";
import { Textarea } from "@/components/ui/textarea";
import { readSpreadsheet } from "@/lib/spreadsheet";
import { cn } from "@/lib/utils";
import {
  importCasesAction,
  lookupListedCaseAction,
  type FoundCase,
  type ImportRow,
} from "@/modules/cases/import-actions";
import {
  caseNumberIn,
  kindFits,
  kindHintIn,
  matchCourt,
  parseList,
} from "@/modules/epep/case-list";

type Field = Exclude<keyof ImportRow, "epep">;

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

/** Rows of one list. Each is asked for in ЕПЕП, one a second, so a longer list is better loaded in parts. */
const MAX_LINES = 200;
const SAVE_PART = 25;
const DRAFT_KEY = "pakto:case-list";

type Lookup =
  | { state: "waiting" }
  | { state: "found"; matches: FoundCase[] }
  | { state: "duplicate"; message: string }
  | { state: "error"; message: string };

type Line = {
  id: string;
  fields: ImportRow;
  number: number | null;
  year: number | null;
  courtId: number | null;
  /** "гр. д." as written, to choose between cases with the same number. */
  hint: string;
  /** Saved as typed, not followed in ЕПЕП: the lawyer said so, or it has no court number at all. */
  manual: boolean;
  lookup: Lookup;
  kindId: number | null;
  /** Why the last attempt to save it failed. */
  problem: string | null;
};
type Court = { id: number; name: string };

const outsideCourt = /консулт|съвет|изпълн|чси/i;

function newLine(fields: ImportRow, courts: Court[]): Line {
  const parts = caseNumberIn(fields.caseNumber ?? "");
  const court = fields.court
    ? matchCourt(fields.court, courts, kindHintIn(fields.caseNumber ?? ""))
    : null;
  return {
    id: crypto.randomUUID(),
    fields,
    number: parts?.number ?? null,
    year: parts?.year ?? null,
    courtId: court?.court.id ?? null,
    hint: kindHintIn(fields.caseNumber ?? "") || (fields.kind ?? ""),
    // No number at all, an advice or a bailiff's case: nothing to look for in the courts' portal.
    manual: !fields.caseNumber?.trim() || outsideCourt.test(fields.kind ?? ""),
    lookup: { state: "waiting" },
    kindId: null,
    problem: null,
  };
}

type Status = {
  label: string;
  variant: BadgeVariant;
  ready: boolean;
  /** Found in ЕПЕП, whatever else is missing. */
  found: boolean;
};

function statusOf(line: Line): Status {
  const status = plainStatus(line);
  // It can be tried again, but the row must not say "Готово" next to the reason it was not saved.
  return line.problem && status.ready
    ? { ...status, label: "Не е записано", variant: "danger-soft" }
    : status;
}

function plainStatus(line: Line): Status {
  const client = (line.fields.client ?? "").trim().length >= 2;
  const no = (label: string, variant: BadgeVariant, found = false) => ({
    label,
    variant,
    ready: false,
    found,
  });
  if (line.manual)
    return client
      ? {
          label: "Без ЕПЕП",
          variant: "neutral-soft",
          ready: true,
          found: false,
        }
      : no("Липсва клиент", "warning-soft");
  if (!line.number || !line.year) return no("Провери номера", "danger-soft");
  if (!line.courtId) return no("Избери съд", "warning-soft");
  if (line.lookup.state === "waiting") return no("Търсим…", "info-soft");
  if (line.lookup.state === "error") return no("Опитай пак", "warning-soft");
  if (line.lookup.state === "duplicate")
    return no("Вече е в Pakto", "neutral-soft", true);
  if (!line.lookup.matches.length) return no("Провери номера", "danger-soft");
  if (!line.kindId) return no("Избери вида", "warning-soft", true);
  if (!client) return no("Липсва клиент", "warning-soft", true);
  return { label: "Готово", variant: "success-soft", ready: true, found: true };
}

const caseWord = (count: number) => (count === 1 ? "дело" : "дела");

/**
 * "Зареди много дела": a pasted list or a spreadsheet, one line per case. Each case is looked up in ЕПЕП and what is
 * missing (client, court, kind, number) is filled in on the same row. Nothing is saved before the button.
 */
export function CaseImport({
  courts,
  clients,
}: {
  courts: Court[];
  clients: string[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ name: string; table: string[][] } | null>(
    null,
  );
  const [mapping, setMapping] = useState<Partial<Record<Field, number>>>({});
  const [lines, setLines] = useState<Line[] | null>(null);
  const [saving, setSaving] = useState<{ done: number; of: number } | null>(
    null,
  );
  const [saved, setSaved] = useState({ all: 0, linked: 0 });
  const [restored, setRestored] = useState(false);

  // A refresh does not lose the list: the lines stay in this tab until they are saved.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const draft = JSON.parse(
          sessionStorage.getItem(DRAFT_KEY) ?? "null",
        ) as {
          text?: string;
          lines?: Line[] | null;
        } | null;
        if (draft?.text) setText(draft.text);
        if (draft?.lines?.length) setLines(draft.lines);
      } catch {
        sessionStorage.removeItem(DRAFT_KEY);
      }
      setRestored(true);
    });
  }, []);
  useEffect(() => {
    if (!restored) return;
    if (!text && !lines?.length) sessionStorage.removeItem(DRAFT_KEY);
    else sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ text, lines }));
  }, [restored, text, lines]);

  const change = (id: string, next: (line: Line) => Line) =>
    setLines(
      (current) =>
        current?.map((line) =>
          line.id === id ? { ...next(line), problem: null } : line,
        ) ?? null,
    );

  // One question at a time: the next line that waits is asked for when the previous answer is in.
  const next = lines?.find(
    (line) =>
      !line.manual &&
      line.lookup.state === "waiting" &&
      line.number &&
      line.year &&
      line.courtId,
  );
  const asking = next
    ? `${next.id}|${next.courtId}|${next.number}|${next.year}`
    : null;
  useEffect(() => {
    if (!asking || saving) return;
    const [id, courtId, number, year] = asking.split("|") as [
      string,
      string,
      string,
      string,
    ];
    let alive = true;
    lookupListedCaseAction({
      courtId: Number(courtId),
      number: Number(number),
      year: Number(year),
    })
      .catch(() => ({
        state: "error" as const,
        message: "Няма връзка. Опитай отново.",
      }))
      .then((lookup) => {
        if (!alive) return;
        change(id, (line) => {
          const matches = lookup.state === "found" ? lookup.matches : [];
          const fitting = matches.filter((item) =>
            kindFits(line.hint, item.kind),
          );
          const only =
            fitting.length === 1
              ? fitting[0]!
              : matches.length === 1 && !line.hint
                ? matches[0]!
                : null;
          return { ...line, lookup, kindId: only?.kindId ?? null };
        });
      });
    return () => {
      alive = false;
    };
  }, [asking, saving]);

  function start(rows: ImportRow[]) {
    if (rows.length > MAX_LINES)
      toast.info(
        `Взехме първите ${MAX_LINES} реда. Останалите зареди след тях.`,
      );
    setLines(rows.slice(0, MAX_LINES).map((row) => newLine(row, courts)));
    setSaved({ all: 0, linked: 0 });
  }

  function readText() {
    const parsed = parseList(text, courts);
    if (!parsed.length) {
      toast.error("Постави поне едно дело.");
      return;
    }
    start(
      parsed.map((row) => ({
        client: row.client,
        email: row.email,
        caseNumber: row.caseNumber,
        court: row.courtId
          ? (courts.find((court) => court.id === row.courtId)?.name ?? "")
          : row.courtText,
        kind: row.hint,
      })),
    );
  }

  async function open(chosen: File | undefined) {
    if (!chosen) return;
    try {
      const table = await readSpreadsheet(chosen);
      if (table.length < 2) {
        toast.error("Във файла няма редове с дела.");
        return;
      }
      setFile({ name: chosen.name, table });
      setMapping(guess(table[0]!));
    } catch {
      toast.error(
        "Не успяхме да прочетем файла. Запази го като .xlsx или .csv и опитай пак.",
      );
    }
  }

  function readFile() {
    if (!file) return;
    start(
      file.table
        .slice(1)
        .map(
          (row) =>
            Object.fromEntries(
              fields.map((field) => [
                field.key,
                mapping[field.key] === undefined
                  ? ""
                  : (row[mapping[field.key]!] ?? ""),
              ]),
            ) as ImportRow,
        ),
    );
  }

  async function save() {
    const ready = (lines ?? []).filter((line) => statusOf(line).ready);
    if (!ready.length) return;
    setSaving({ done: 0, of: ready.length });
    const gone = new Set<string>();
    let linked = 0;
    for (let index = 0; index < ready.length; index += SAVE_PART) {
      const part = ready.slice(index, index + SAVE_PART);
      const result = await importCasesAction(
        part.map((line) => ({
          ...line.fields,
          epep: line.manual
            ? null
            : {
                courtId: line.courtId!,
                kindId: line.kindId!,
                number: line.number!,
                year: line.year!,
              },
        })),
      ).catch(() => ({ rows: [], error: "Няма връзка. Опитай отново." }));
      const problems = new Map<string, string>();
      part.forEach((line, position) => {
        const row = result.rows[position];
        if (row?.saved) {
          gone.add(line.id);
          if (!line.manual) linked++;
        } else if (row?.message) problems.set(line.id, row.message);
      });
      setLines(
        (current) =>
          current
            ?.filter((line) => !gone.has(line.id))
            .map((line) =>
              problems.has(line.id)
                ? problems.get(line.id)!.match(/вече е в Pakto|Повтаря ред/)
                  ? {
                      ...line,
                      lookup: {
                        state: "duplicate",
                        message: problems.get(line.id)!,
                      },
                    }
                  : { ...line, problem: problems.get(line.id)! }
                : line,
            ) ?? null,
      );
      setSaving({ done: gone.size, of: ready.length });
      if (result.error) {
        toast.error(result.error);
        break;
      }
    }
    setSaving(null);
    setSaved((before) => ({
      all: before.all + gone.size,
      linked: before.linked + linked,
    }));
  }

  function reset() {
    setLines(null);
    setText("");
    setFile(null);
    setSaved({ all: 0, linked: 0 });
  }

  const statuses = (lines ?? []).map(statusOf);
  const ready = statuses.filter((item) => item.ready).length;
  const found = statuses.filter((item) => item.found).length;
  const searching = lines?.some((line) => statusOf(line).label === "Търсим…");
  const missing = (lines ?? []).filter(
    (line) =>
      !line.manual &&
      line.lookup.state === "found" &&
      !line.lookup.matches.length,
  ).length;
  const waiting = statuses.filter(
    (item) => item.variant === "warning-soft",
  ).length;

  const summary = saved.all ? (
    <div
      role="status"
      className="grid max-w-2xl gap-3 border border-ink bg-card p-5"
    >
      <b className="text-2xl tracking-tight">
        {saved.all === 1
          ? "Заредено е 1 дело"
          : `Заредени са ${saved.all} дела`}
      </b>
      <p className="text-sm text-muted-foreground">
        {saved.linked
          ? "Заседанията и актовете влизат сами през следващите минути. Можеш да затвориш страницата. "
          : ""}
        На клиентите не е изпратено нищо.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/app/projects"
          className="inline-flex h-11 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Към делата
        </Link>
        {!lines?.length ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onPress={reset}
          >
            Зареди още
          </Button>
        ) : null}
      </div>
    </div>
  ) : null;

  if (lines?.length)
    return (
      <div className="grid gap-5">
        {summary}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              aria-live="polite"
            >
              {searching
                ? `Търсим в ЕПЕП… ${lines.length - statuses.filter((item) => item.label === "Търсим…").length} от ${lines.length}`
                : saved.all
                  ? `Остават ${lines.length} ${caseWord(lines.length)}`
                  : `Намерихме ${found} от ${lines.length} ${caseWord(lines.length)}`}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {[
                waiting
                  ? `${waiting} ${waiting === 1 ? "чака" : "чакат"} твоя избор`
                  : null,
                missing ? `${missing} няма в портала` : null,
              ]
                .filter(Boolean)
                .join(", ")}
              {waiting || missing ? ". " : ""}
              Нищо не се записва, преди да натиснеш бутона.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              isDisabled={Boolean(saving)}
              onPress={() => {
                setLines(null);
                setSaved({ all: 0, linked: 0 });
              }}
            >
              Назад към списъка
            </Button>
            <Button
              type="button"
              className="h-11 px-5 max-sm:flex-1"
              isDisabled={Boolean(saving) || !ready}
              onPress={() => void save()}
            >
              {saving
                ? `Записваме ${saving.done} от ${saving.of}…`
                : `Зареди ${ready} ${ready === 1 ? "готово" : "готови"}`}
            </Button>
          </div>
        </div>
        <ul className="border border-ink bg-card">
          <li className="hidden grid-cols-[1.2fr_1.5fr_1.4fr_1.8fr_9rem_2.5rem] gap-4 border-b border-ink px-4 py-2.5 text-sm text-muted-foreground lg:grid">
            <span>Дело</span>
            <span>Съд</span>
            <span>Клиент</span>
            <span>Какво намерихме</span>
            <span />
            <span />
          </li>
          {lines.map((line, index) => (
            <ListLine
              key={line.id}
              line={line}
              status={statuses[index]!}
              courts={courts}
              clients={clients}
              busy={Boolean(saving)}
              onChange={(update) => change(line.id, update)}
              onRemove={() =>
                setLines(
                  (current) =>
                    current?.filter((item) => item.id !== line.id) ?? null,
                )
              }
            />
          ))}
        </ul>
      </div>
    );

  if (summary) return summary;

  const headers = file?.table[0] ?? [];
  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <section className="grid content-start gap-3">
        <h2 className="text-xl font-bold tracking-tight">Постави списък</h2>
        <p className="text-sm text-muted-foreground">
          По едно дело на ред: номер, съд и клиент. Pakto намира всяко дело в
          ЕПЕП и следи заседанията и актовете му.
        </p>
        <Textarea
          aria-label="Списък с дела"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={9}
          placeholder={
            "гр.д. 1482/2026, РС Пловдив, Иван Петров\nт.д. 211/2025, ОС Варна, Алфа Трейд ООД\n1000/2025, РС Пазарджик, Мария Колева"
          }
          className="min-h-56 font-mono text-base md:text-sm"
        />
        <Button
          type="button"
          className="h-11 justify-self-start px-6 max-sm:w-full"
          isDisabled={!text.trim() || !courts.length}
          onPress={readText}
        >
          Намери делата
        </Button>
        {!courts.length ? (
          <p className="text-sm text-warn">
            Списъкът със съдилища от ЕПЕП не се зареди. Опитай пак след малко.
          </p>
        ) : null}
      </section>
      <section className="grid content-start gap-3">
        <h2 className="text-xl font-bold tracking-tight">Или качи Excel</h2>
        <p className="text-sm text-muted-foreground">
          Първият ред са заглавията на колоните, всеки следващ е едно дело. Качи
          своята таблица или нашия образец.
        </p>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          aria-label="Файл с дела"
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-2"
            onPress={() => input.current?.click()}
          >
            <Upload className="size-4" /> {file ? "Друг файл" : "Избери файл"}
          </Button>
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${TEMPLATE}`)}`}
            download="pakto-dela-obrazec.csv"
            className="inline-flex h-11 items-center gap-2 px-2 text-sm font-medium underline underline-offset-4"
          >
            <Download className="size-4" /> Изтегли образец
          </a>
        </div>
        {file ? (
          <>
            <p className="text-sm">
              {file.name} · {file.table.length - 1}{" "}
              {file.table.length === 2 ? "ред" : "реда"}
            </p>
            <p className="text-sm text-muted-foreground">
              Познахме колоните по заглавията. Поправи, ако нещо не е вярно.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <div
                  key={field.key}
                  className="grid content-start gap-1.5 text-sm font-medium"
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
                    onChange={(value) =>
                      setMapping((current) => {
                        const updated = { ...current };
                        if (value === "") delete updated[field.key];
                        else updated[field.key] = Number(value);
                        return updated;
                      })
                    }
                    className="h-11"
                    options={[
                      { value: "", label: "Няма такава колона" },
                      ...headers.map((header, index) => ({
                        value: String(index),
                        label: header || `Колона ${index + 1}`,
                      })),
                    ]}
                  />
                </div>
              ))}
            </div>
            <Button
              type="button"
              className="h-11 justify-self-start px-6 max-sm:w-full"
              isDisabled={
                mapping.client === undefined && mapping.caseNumber === undefined
              }
              onPress={readFile}
            >
              Намери делата
            </Button>
          </>
        ) : null}
      </section>
    </div>
  );
}

const cellLabel = "text-xs text-muted-foreground lg:sr-only";

/** One case of the list; whatever is missing is filled in here. */
function ListLine({
  line,
  status,
  courts,
  clients,
  busy,
  onChange,
  onRemove,
}: {
  line: Line;
  status: Status;
  courts: Court[];
  clients: string[];
  busy: boolean;
  onChange: (update: (line: Line) => Line) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState<"number" | "court" | "client" | null>(
    null,
  );
  const [draft, setDraft] = useState("");
  const { fields: row, lookup } = line;
  const matches = lookup.state === "found" ? lookup.matches : [];
  const chosen = matches.find((item) => item.kindId === line.kindId);
  const court = courts.find((item) => item.id === line.courtId);
  const sameCity = (item: Court) =>
    Boolean(row.court) &&
    item.name.toLowerCase().endsWith(row.court!.toLowerCase());
  const notFound = lookup.state === "found" && !matches.length && !line.manual;
  const again = (line: Line): Line => ({
    ...line,
    manual: false,
    lookup: { state: "waiting" },
    kindId: null,
  });
  const linkClass = "min-h-9 text-left text-blue underline underline-offset-4";

  function saveClient(name: string) {
    setEditing(null);
    onChange((current) => ({
      ...current,
      fields: { ...current.fields, client: name.trim() },
    }));
  }

  function saveNumber() {
    setEditing(null);
    const parts = caseNumberIn(draft);
    if (!parts) {
      if (draft.trim()) toast.error("Напиши номера така: 1482/2026.");
      return;
    }
    onChange((current) => ({
      ...again(current),
      number: parts.number,
      year: parts.year,
      hint: kindHintIn(draft) || current.hint,
      fields: { ...current.fields, caseNumber: draft.trim() },
    }));
  }

  return (
    <li className="grid gap-3 border-b px-4 py-3.5 text-sm last:border-b-0 lg:grid-cols-[1.2fr_1.5fr_1.4fr_1.8fr_9rem_2.5rem] lg:items-center lg:gap-4">
      <div className="min-w-0 max-lg:flex max-lg:items-start max-lg:justify-between max-lg:gap-3">
        <div className="min-w-0 flex-1">
          {editing === "number" ? (
            <Input
              autoFocus
              aria-label="Номер на делото"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={saveNumber}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveNumber();
                if (event.key === "Escape") setEditing(null);
              }}
              placeholder="1482/2026"
              className="h-10"
            />
          ) : (
            <button
              type="button"
              disabled={busy}
              aria-label={`Промени номера ${row.caseNumber ?? ""}`}
              onClick={() => {
                setDraft(row.caseNumber ?? "");
                setEditing("number");
              }}
              className="min-h-9 text-left font-semibold underline-offset-4 hover:underline"
            >
              {row.caseNumber || row.name || "Без номер"}
            </button>
          )}
        </div>
        <span className="flex shrink-0 items-center gap-1 lg:hidden">
          <Badge variant={status.variant}>{status.label}</Badge>
          <RemoveButton busy={busy} onRemove={onRemove} />
        </span>
      </div>
      <div className="min-w-0">
        <span className={cellLabel}>Съд</span>
        {editing === "court" || (!line.courtId && !line.manual) ? (
          <SearchSelect
            aria-label="Съд"
            value={line.courtId ? String(line.courtId) : ""}
            onChange={(value) => {
              if (!value) return;
              setEditing(null);
              onChange((current) => ({
                ...again(current),
                courtId: Number(value),
                fields: {
                  ...current.fields,
                  court:
                    courts.find((item) => item.id === Number(value))?.name ??
                    "",
                },
              }));
            }}
            placeholder={
              row.court ? `„${row.court}“? Избери съд` : "Избери съд"
            }
            options={[
              // "Хасково" was written: the courts of that city come first.
              ...courts.filter((item) => sameCity(item)),
              ...courts.filter((item) => !sameCity(item)),
            ].map((item) => ({ value: String(item.id), label: item.name }))}
          />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditing("court")}
            className="block min-h-9 text-left underline-offset-4 hover:underline"
          >
            {court?.name || row.court || (
              <span className="text-muted-foreground">Без съд</span>
            )}
          </button>
        )}
      </div>
      <div className="min-w-0">
        <span className={cellLabel}>Клиент</span>
        {editing === "client" ? (
          <form
            className="flex gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              saveClient(draft);
            }}
          >
            <SuggestInput
              aria-label="Клиент"
              value={draft}
              onChange={setDraft}
              onPick={saveClient}
              suggestions={clients}
              placeholder="Име или фирма"
              emptyText="Ще се запише като нов клиент."
            />
            <Button type="submit" className="h-10 shrink-0">
              Готово
            </Button>
          </form>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDraft(row.client ?? "");
              setEditing("client");
            }}
            className={cn(
              "block",
              row.client
                ? "min-h-9 text-left underline-offset-4 hover:underline"
                : linkClass,
            )}
          >
            {row.client || "Избери клиент"}
          </button>
        )}
      </div>
      <div className="min-w-0">
        <span className={cellLabel}>Какво намерихме</span>
        {line.problem ? (
          <p className="text-late">{line.problem}</p>
        ) : line.manual ? (
          <p className="text-muted-foreground">
            Записва се, както е написано. Няма да се следи в ЕПЕП.
            {line.number && line.courtId ? (
              <button
                type="button"
                onClick={() => onChange(again)}
                className={cn(linkClass, "block")}
              >
                Потърси го в ЕПЕП
              </button>
            ) : null}
          </p>
        ) : lookup.state === "error" ? (
          <p>
            {lookup.message}{" "}
            <button
              type="button"
              onClick={() => onChange(again)}
              className={linkClass}
            >
              Опитай пак
            </button>
          </p>
        ) : lookup.state === "duplicate" ? (
          <p className="text-muted-foreground">{lookup.message}</p>
        ) : notFound ? (
          <p>
            Няма такова дело в портала.{" "}
            <button
              type="button"
              onClick={() =>
                onChange((current) => ({ ...current, manual: true }))
              }
              className={linkClass}
            >
              Добави без ЕПЕП
            </button>
          </p>
        ) : matches.length && !chosen ? (
          <div className="grid gap-1">
            <FormSelect
              aria-label="Вид дело"
              value=""
              onChange={(value) =>
                onChange((current) => ({
                  ...current,
                  kindId: Number(value) || null,
                }))
              }
              placeholder={
                matches.length > 1
                  ? `${matches.length} дела с този номер. Избери вида`
                  : "Друг вид, отколкото си написал. Това ли е?"
              }
              className="h-auto min-h-10 py-1.5 whitespace-normal *:data-[slot=select-value]:block *:data-[slot=select-value]:text-left"
              options={matches.map((item) => ({
                value: String(item.kindId),
                label: `${item.kind}${item.judge ? ` · съдия ${item.judge}` : ""}`,
              }))}
            />
          </div>
        ) : chosen ? (
          <p>
            {chosen.kind}
            <span className="text-muted-foreground">
              {chosen.judge ? ` · съдия ${chosen.judge}` : ""}
              {chosen.formed
                ? ` · от ${chosen.formed.split("-").reverse().join(".")}`
                : ""}
            </span>
            {chosen.restricted ? <Restricted /> : null}
            {matches.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  onChange((current) => ({ ...current, kindId: null }))
                }
                className={cn(linkClass, "ml-1")}
              >
                Избери друго
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
      <span className="hidden lg:block">
        <Badge variant={status.variant}>{status.label}</Badge>
      </span>
      <span className="hidden lg:block">
        <RemoveButton busy={busy} onRemove={onRemove} />
      </span>
    </li>
  );
}

function Restricted() {
  return (
    <span className="block text-warn">
      Ограничен достъп: в справката може да липсват заседания и актове.
    </span>
  );
}

function RemoveButton({
  busy,
  onRemove,
}: {
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      isDisabled={busy}
      aria-label="Махни реда"
      onPress={onRemove}
      className="text-muted-foreground"
    >
      <X className="size-4" />
    </Button>
  );
}
