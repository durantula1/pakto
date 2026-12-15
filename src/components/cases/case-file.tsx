"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState } from "react";

import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { type EventFormOptions } from "@/components/calendar/event-form";
import {
  EventItem,
  NewEventSheet,
  type EventView,
} from "@/components/calendar/event-sheet";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Calculator,
  CalendarClock,
  ChevronDown,
  Gavel,
  Plus,
} from "lucide-react";
import { DeadlineCalculator } from "@/components/cases/deadline-calculator";
import { CaseLinks, type CaseLinkItem } from "@/components/cases/case-links";
import { CaseParties } from "@/components/cases/case-parties";
import {
  DocumentRequests,
  type DocumentRequestItem,
} from "@/components/cases/document-requests";
import type { CasePartiesData } from "@/modules/cases/party-queries";
import { EpepLink, type EpepView } from "@/components/cases/epep-link";
import { unlinkEpepCaseAction } from "@/modules/epep/actions";
import type {
  CaseKind,
  ProceedingInstance,
  ProceedingStatus,
} from "@/db/schema";
import {
  addProceedingAction,
  deleteProceedingAction,
  setCaseKindAction,
  updateProceedingAction,
} from "@/modules/cases/actions";
import {
  caseKindLabels,
  instanceLabels,
  instanceShort,
  proceedingStatusLabels,
} from "@/modules/cases/labels";

export type ProceedingView = {
  id: string;
  instance: ProceedingInstance;
  court: string | null;
  caseNumber: string | null;
  panel: string | null;
  status: ProceedingStatus;
  epep: EpepView;
};

const instances = Object.keys(instanceLabels) as ProceedingInstance[];

const proceedingBadge: Record<ProceedingStatus, BadgeVariant> = {
  pending: "info-soft",
  suspended: "warning-soft",
  decided: "success-soft",
  closed: "stone-soft",
};

/**
 * "Досие": the case as a folder of proceedings (first instance, appeal, cassation, enforcement), each
 * with its own court and number, and the case's hearings and deadlines underneath.
 */
export function CaseFile({
  projectId,
  caseKind,
  proceedings,
  links,
  parties,
  requests,
  hasClient,
  events,
  options,
  canManage,
  calendar,
  today,
}: {
  projectId: string;
  caseKind: CaseKind;
  proceedings: ProceedingView[];
  links: CaseLinkItem[];
  parties: CasePartiesData;
  requests: DocumentRequestItem[];
  hasClient: boolean;
  events: EventView[];
  options: EventFormOptions;
  canManage: boolean;
  calendar: boolean;
  today: string;
}) {
  const [adding, setAdding] = useState(false);
  const [allUpcoming, setAllUpcoming] = useState(false);
  const upcoming = events.filter(
    (event) => event.date >= today && event.status === "scheduled",
  );
  const past = events
    .filter((event) => !(event.date >= today && event.status === "scheduled"))
    .reverse();
  const labelled = proceedings.map((item) => ({
    id: item.id,
    label: [instanceShort[item.instance], item.caseNumber, item.court]
      .filter(Boolean)
      .join(" · "),
  }));
  return (
    <div className="grid gap-6">
      <NextUp upcoming={upcoming} today={today} />
      {/* Large screens: proceedings on the left; deadlines, parties and linked cases in a column on the
    // right, so all of them are in view without scrolling. Phones: one column, deadlines first. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <aside className="grid min-w-0 gap-8 lg:order-2">
          <section className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight">
                Заседания и срокове
              </h2>
              {canManage ? (
                <AddToCalendarMenu
                  projectId={projectId}
                  proceedings={labelled}
                  options={options}
                  calendar={calendar}
                  today={today}
                />
              ) : null}
            </div>
            {!calendar ? (
              <p className="text-sm text-muted-foreground">
                Включи модул „Календар“ от Настройки → Фирма → Модули, за да
                водиш заседанията и сроковете тук.
              </p>
            ) : null}
            {upcoming.length ? (
              <div className="grid border-t border-ink">
                {(allUpcoming ? upcoming : upcoming.slice(0, 5)).map(
                  (event) => (
                    <div
                      key={event.id}
                      className="grid grid-cols-[6.5rem_1fr] items-start gap-2"
                    >
                      <span className="pt-3 font-mono text-xs text-muted-foreground">
                        {event.date.split("-").reverse().join(".")}
                      </span>
                      <EventItem event={event} options={options} />
                    </div>
                  ),
                )}
                {upcoming.length > 5 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onPress={() => setAllUpcoming((value) => !value)}
                    className="h-9 justify-self-start px-2 text-sm"
                  >
                    {allUpcoming
                      ? "Покажи по-малко"
                      : `Покажи всички (${upcoming.length})`}
                  </Button>
                ) : null}
              </div>
            ) : calendar ? (
              <p className="border-y py-4 text-sm text-muted-foreground">
                Нищо предстоящо.
              </p>
            ) : null}
            {past.length ? (
              <details className="group">
                <summary className="cursor-pointer text-sm text-muted-foreground">
                  Минали ({past.length})
                </summary>
                <div className="mt-2 grid border-t">
                  {past.map((event) => (
                    <div
                      key={event.id}
                      className="grid grid-cols-[6.5rem_1fr] items-start gap-2 opacity-80"
                    >
                      <span className="pt-3 font-mono text-xs text-muted-foreground">
                        {event.date.split("-").reverse().join(".")}
                      </span>
                      <EventItem event={event} options={options} />
                    </div>
                  ))}
                </div>
              </details>
            ) : null}
          </section>

          <MoreAboutCase
            sections={[
              {
                id: "requests",
                label: "Документи от клиента",
                count: requests.length,
                node: (
                  <DocumentRequests
                    projectId={projectId}
                    requests={requests}
                    canManage={canManage}
                    hasClient={hasClient}
                    today={today}
                  />
                ),
              },
              {
                id: "parties",
                label: "Страни",
                count: parties.parties.length + parties.alerts.length,
                node: (
                  <CaseParties
                    projectId={projectId}
                    parties={parties.parties}
                    client={parties.client}
                    alerts={parties.alerts}
                    canManage={canManage}
                  />
                ),
              },
              {
                id: "links",
                label: "Свързани дела",
                count: links.length,
                node: (
                  <CaseLinks
                    projectId={projectId}
                    links={links}
                    canManage={canManage}
                  />
                ),
              },
            ]}
          />
        </aside>

        <div className="grid min-w-0 gap-8 lg:order-1">
          <section className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight">Производства</h2>
              {canManage ? (
                <ActionForm
                  action={setCaseKindAction}
                  success="Видът на делото е запазен"
                  className="flex items-center gap-2 text-sm"
                >
                  <input type="hidden" name="projectId" value={projectId} />
                  <span className="text-muted-foreground">Вид дело</span>
                  <div className="w-44">
                    <FormSelect
                      name="caseKind"
                      aria-label="Вид на делото"
                      defaultValue={caseKind}
                      submitOnChange
                      className="h-9"
                      options={(Object.keys(caseKindLabels) as CaseKind[]).map(
                        (kind) => ({
                          value: kind,
                          label: caseKindLabels[kind],
                        }),
                      )}
                    />
                  </div>
                </ActionForm>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Вид дело: {caseKindLabels[caseKind]}
                </span>
              )}
            </div>
            {proceedings.length ? (
              <ol className="grid border-t border-ink">
                {proceedings.map((item, index) => (
                  <ProceedingRow
                    key={item.id}
                    item={item}
                    index={index}
                    canManage={canManage}
                  />
                ))}
              </ol>
            ) : (
              <p className="border-y py-4 text-sm text-muted-foreground">
                Няма производство. Добави го, когато делото е заведено.
              </p>
            )}
            {canManage ? (
              adding ? (
                <ActionForm
                  action={addProceedingAction}
                  success="Производството е добавено"
                  onSuccess={() => setAdding(false)}
                  className="grid gap-3 border border-ink p-4 sm:grid-cols-2"
                >
                  <input type="hidden" name="projectId" value={projectId} />
                  <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                    Инстанция
                    <FormSelect
                      name="instance"
                      aria-label="Инстанция"
                      defaultValue={
                        proceedings.length
                          ? proceedings.at(-1)!.instance === "first"
                            ? "appeal"
                            : proceedings.at(-1)!.instance === "appeal"
                              ? "cassation"
                              : "enforcement"
                          : "first"
                      }
                      className="h-11"
                      options={instances.map((item) => ({
                        value: item,
                        label: instanceLabels[item],
                      }))}
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Съд или орган
                    <Input
                      name="court"
                      maxLength={120}
                      placeholder="СГС"
                      className="h-11"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Номер
                    <Input
                      name="caseNumber"
                      maxLength={60}
                      placeholder="в.гр.д. 512/2027"
                      className="h-11"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                    Състав или съдебен изпълнител
                    <Input
                      name="panel"
                      maxLength={120}
                      placeholder="II-В въззивен състав"
                      className="h-11"
                    />
                  </label>
                  {proceedings.some((item) => item.status === "pending") ? (
                    <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                      Кое производство е решено
                      <FormSelect
                        name="closeProceedingId"
                        aria-label="Кое производство е решено"
                        defaultValue={
                          proceedings.findLast(
                            (item) => item.status === "pending",
                          )?.id ?? ""
                        }
                        className="h-11"
                        options={[
                          ...labelled
                            .filter((item) =>
                              proceedings.some(
                                (row) =>
                                  row.id === item.id &&
                                  row.status === "pending",
                              ),
                            )
                            .map((item) => ({
                              value: item.id,
                              label: item.label,
                            })),
                          { value: "", label: "Никое, всички продължават" },
                        ]}
                      />
                    </label>
                  ) : null}
                  <div className="flex gap-2 sm:col-span-2">
                    <ActionSubmit className="h-10">Добави</ActionSubmit>
                    <Button
                      type="button"
                      variant="outline"
                      onPress={() => setAdding(false)}
                      className="h-10"
                    >
                      Откажи
                    </Button>
                  </div>
                </ActionForm>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  onPress={() => setAdding(true)}
                  className="h-9 justify-self-start px-0 text-sm underline underline-offset-4 hover:bg-transparent"
                >
                  + Добави производство (въззивно, касационно, изпълнително)
                </Button>
              )
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}

function ProceedingRow({
  item,
  index,
  canManage,
}: {
  item: ProceedingView;
  index: number;
  canManage: boolean;
}) {
  const [editing, setEditing] = useState(false);
  // A finished proceeding is one line; its ЕПЕП details open on demand.
  const active = item.status === "pending" || item.status === "suspended";
  const [open, setOpen] = useState(active);
  if (editing) {
    return (
      <li className="border-b py-3">
        <ActionForm
          action={updateProceedingAction}
          success="Запазено"
          onSuccess={() => setEditing(false)}
          className="grid gap-3 sm:grid-cols-2"
        >
          <input type="hidden" name="proceedingId" value={item.id} />
          <label className="grid gap-1.5 text-sm font-medium">
            Инстанция
            <FormSelect
              name="instance"
              aria-label="Инстанция"
              defaultValue={item.instance}
              className="h-11"
              options={instances.map((value) => ({
                value,
                label: instanceLabels[value],
              }))}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Състояние
            <FormSelect
              name="status"
              aria-label="Състояние"
              defaultValue={item.status}
              className="h-11"
              options={(
                Object.keys(proceedingStatusLabels) as ProceedingStatus[]
              ).map((value) => ({
                value,
                label: proceedingStatusLabels[value],
              }))}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Съд или орган
            <Input
              name="court"
              defaultValue={item.court ?? ""}
              maxLength={120}
              className="h-11"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Номер
            <Input
              name="caseNumber"
              defaultValue={item.caseNumber ?? ""}
              maxLength={60}
              className="h-11"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Състав
            <Input
              name="panel"
              defaultValue={item.panel ?? ""}
              maxLength={120}
              className="h-11"
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <ActionSubmit className="h-10">Запази</ActionSubmit>
            <Button
              type="button"
              variant="outline"
              onPress={() => setEditing(false)}
              className="h-10"
            >
              Откажи
            </Button>
          </div>
        </ActionForm>
        <ActionForm
          action={deleteProceedingAction}
          success="Производството е изтрито"
          className="mt-2"
        >
          <input type="hidden" name="proceedingId" value={item.id} />
          <ActionSubmit variant="outline" className="text-late">
            Изтрий производството
          </ActionSubmit>
        </ActionForm>
        {item.epep.linked ? (
          <ActionForm
            action={unlinkEpepCaseAction}
            success="Връзката с ЕПЕП е премахната"
            className="mt-2"
          >
            <input type="hidden" name="proceedingId" value={item.id} />
            <ActionSubmit variant="outline">
              Премахни връзката с ЕПЕП
            </ActionSubmit>
          </ActionForm>
        ) : null}
      </li>
    );
  }
  return (
    <li className="grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-2 border-b py-3">
      <span className="font-mono text-sm text-blue">
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="min-w-0">
        <p className="font-semibold">
          {instanceLabels[item.instance]}
          {item.court ? ` · ${item.court}` : ""}
        </p>
        <p className="text-sm text-muted-foreground">
          {[item.caseNumber, item.panel].filter(Boolean).join(" · ") ||
            "Без номер"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={proceedingBadge[item.status]}>
          {proceedingStatusLabels[item.status]}
        </Badge>
        {canManage ? (
          <Button
            type="button"
            variant="ghost"
            onPress={() => setEditing(true)}
            className="h-8 px-2 text-sm"
          >
            Промени
          </Button>
        ) : null}
      </div>
      {open || !item.epep.linked ? (
        <EpepLink
          proceedingId={item.id}
          epep={item.epep}
          canManage={canManage}
        />
      ) : null}
      {!active && item.epep.linked ? (
        <Button
          type="button"
          variant="ghost"
          onPress={() => setOpen((value) => !value)}
          className="col-start-2 h-8 justify-self-start px-0 text-sm text-muted-foreground"
        >
          {open ? "Скрий подробностите" : "Покажи подробностите"}
        </Button>
      ) : null}
    </li>
  );
}

const shortDay = new Intl.DateTimeFormat("bg-BG", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

function inDays(date: string, today: string) {
  const days = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
  return days === 0 ? "днес" : days === 1 ? "утре" : `след ${days} дни`;
}

/** The next hearing and the next deadline, above everything else; nothing when neither is set. */
function NextUp({ upcoming, today }: { upcoming: EventView[]; today: string }) {
  const hearing = upcoming.find((event) => event.kind === "hearing");
  const deadline = upcoming.find((event) => event.kind === "deadline");
  const items = [
    hearing ? { label: "Заседание", event: hearing } : null,
    deadline ? { label: "Срок", event: deadline } : null,
  ].filter((item) => item !== null);
  if (!items.length) return null;
  return (
    <section
      aria-label="Следващо по делото"
      className="grid gap-x-8 gap-y-2 border border-ink bg-card px-4 py-3 sm:grid-cols-2"
    >
      {items.map(({ label, event }) => (
        <p key={label} className="grid min-w-0 gap-0.5">
          <span className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
            Следващ{label === "Срок" ? "" : "о"} {label.toLowerCase()} ·{" "}
            {inDays(event.date, today)}
          </span>
          <span className="truncate font-semibold">
            {shortDay.format(new Date(`${event.date}T12:00:00Z`))}
            {event.time ? `, ${event.time}` : ""} · {event.title}
          </span>
        </p>
      ))}
    </section>
  );
}

/** One button for everything that goes in the calendar: a hearing or other event, or a deadline counted from service. */
function AddToCalendarMenu({
  projectId,
  proceedings,
  options,
  calendar,
  today,
}: {
  projectId: string;
  proceedings: { id: string; label: string }[];
  options: EventFormOptions;
  calendar: boolean;
  today: string;
}) {
  const [open, setOpen] = useState<"event" | "deadline" | "calc" | null>(null);
  const defaults = {
    projectId,
    proceedingId: proceedings.at(-1)?.id ?? null,
    date: today,
  };
  return (
    <>
      <DropdownMenuTrigger>
        <Button type="button" className="min-h-10 gap-2 px-4">
          <Plus className="size-4" /> Срок или заседание
          <ChevronDown className="size-4" />
        </Button>
        <DropdownMenu
          placement="bottom end"
          onAction={(key) => setOpen(key as "event" | "deadline" | "calc")}
          className="min-w-72"
        >
          <DropdownMenuItem
            id="calc"
            textValue="Срок от връчване"
            className="min-h-11 gap-2"
          >
            <Calculator className="size-4" />
            <span className="grid">
              Срок от връчване
              <span className="text-xs text-muted-foreground">
                Датата се изчислява по закон
              </span>
            </span>
          </DropdownMenuItem>
          {calendar ? (
            <DropdownMenuItem
              id="deadline"
              textValue="Срок с известна дата"
              className="min-h-11 gap-2"
            >
              <CalendarClock className="size-4" /> Срок с известна дата
            </DropdownMenuItem>
          ) : null}
          {calendar ? (
            <DropdownMenuItem
              id="event"
              textValue="Заседание или друго събитие"
              className="min-h-11 gap-2"
            >
              <Gavel className="size-4" /> Заседание или друго събитие
            </DropdownMenuItem>
          ) : null}
        </DropdownMenu>
      </DropdownMenuTrigger>
      <DeadlineCalculator
        projectId={projectId}
        proceedings={proceedings}
        today={today}
        calendar={calendar}
        open={open === "calc"}
        onOpenChange={(value) => setOpen(value ? "calc" : null)}
      />
      {calendar ? (
        <NewEventSheet
          // A new key per kind so the form starts on the chosen kind.
          key={open === "deadline" ? "deadline" : "event"}
          options={options}
          defaults={{
            ...defaults,
            kind: open === "deadline" ? "deadline" : "hearing",
          }}
          open={open === "event" || open === "deadline"}
          onOpenChange={(value) => (value ? null : setOpen(null))}
        />
      ) : null}
    </>
  );
}

/**
 * Parties, linked cases and document requests: shown in full once they hold something. Empty ones
 * fold into one line with their counts, so a new case is not a column of empty headings.
 */
function MoreAboutCase({
  sections,
}: {
  sections: {
    id: string;
    label: string;
    count: number;
    node: React.ReactNode;
  }[];
}) {
  const filled = sections.filter((section) => section.count > 0);
  const empty = sections.filter((section) => section.count === 0);
  return (
    <>
      {filled.map((section) => (
        <div key={section.id} className="min-w-0">
          {section.node}
        </div>
      ))}
      {empty.length ? (
        <details className="group min-w-0 border-y border-ink">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm [&::-webkit-details-marker]:hidden">
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {empty.map((section) => (
                <span key={section.id}>
                  {section.label}{" "}
                  <span className="font-mono text-muted-foreground">0</span>
                </span>
              ))}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-medium">
              Добави
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <div className="grid gap-8 pt-2 pb-6">
            {empty.map((section) => (
              <div key={section.id} className="min-w-0">
                {section.node}
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}
