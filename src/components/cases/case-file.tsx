"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState } from "react";

import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { CaseKindField } from "@/components/cases/case-kind-field";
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
import { ShareHearings } from "@/components/cases/share-hearings";
import { CaseLinks, type CaseLinkItem } from "@/components/cases/case-links";
import type { DocumentRequestItem } from "@/components/cases/document-requests";
import { DetailTabLink } from "@/components/workspace/detail-tabs";
import { cn } from "@/lib/utils";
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
  caseKindLabel,
  instanceLabels,
  instanceShort,
  proceedingStatusLabel,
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

/** The date beside the event; on phones above it, so the title keeps the whole width. */
const eventRowClassName =
  "grid grid-cols-1 items-start sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-2";

const instances = Object.keys(instanceLabels) as ProceedingInstance[];

const proceedingBadge: Record<ProceedingStatus, BadgeVariant> = {
  pending: "info-soft",
  suspended: "warning-soft",
  decided: "success-soft",
  closed: "stone-soft",
};

function labelProceedings(proceedings: ProceedingView[]) {
  return proceedings.map((item) => ({
    id: item.id,
    label: [instanceShort[item.instance], item.caseNumber, item.court]
      .filter(Boolean)
      .join(" · "),
  }));
}

function splitEvents(events: EventView[], today: string) {
  const isUpcoming = (event: EventView) =>
    event.date >= today && event.status === "scheduled";
  return {
    upcoming: events.filter(isUpcoming),
    past: events.filter((event) => !isUpcoming(event)).reverse(),
  };
}

/**
 * "Преглед": the next hearing and deadline in large type, then one list by date: what is coming
 * (hearings, deadlines, documents the client still owes) and what has happened (acts from ЕПЕП,
 * past hearings). Nothing empty is shown.
 */
export function CaseOverview({
  projectId,
  proceedings,
  outsideCourt,
  events,
  requests,
  options,
  canManage,
  calendar,
  today,
}: {
  projectId: string;
  proceedings: ProceedingView[];
  /** Reads "казус" instead of "дело". */
  outsideCourt: boolean;
  events: EventView[];
  requests: DocumentRequestItem[];
  options: EventFormOptions;
  canManage: boolean;
  calendar: boolean;
  today: string;
}) {
  const { upcoming, past } = splitEvents(events, today);
  type Row =
    | { type: "event"; date: string; event: EventView }
    | { type: "request"; date: string; request: DocumentRequestItem }
    | {
        type: "act";
        date: string;
        act: ProceedingView["epep"]["acts"][number];
        proceeding: string;
      };
  const ahead: Row[] = [
    ...upcoming.map((event) => ({
      type: "event" as const,
      date: event.date,
      event,
    })),
    ...requests
      .filter((item) => item.status === "open" || item.status === "received")
      .map((request) => ({
        type: "request" as const,
        date: request.dueOn ?? "9999-12-31",
        request,
      })),
  ].sort((x, y) => x.date.localeCompare(y.date));
  const behind: Row[] = [
    ...past
      .slice(0, 5)
      .map((event) => ({ type: "event" as const, date: event.date, event })),
    ...proceedings.flatMap((item) =>
      item.epep.acts
        .filter((act) => act.signedOn)
        .map((act) => ({
          type: "act" as const,
          date: act.signedOn!,
          act,
          proceeding: instanceShort[item.instance],
        })),
    ),
  ]
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 6);
  const date = (value: string) =>
    value === "9999-12-31" ? "без срок" : value.split("-").reverse().join(".");
  const row = (item: Row, faded = false) => {
    if (item.type === "event")
      return (
        <div
          key={`e${item.event.id}`}
          className={cn(eventRowClassName, faded && "opacity-80")}
        >
          <span className="pt-3 font-mono text-xs text-muted-foreground max-sm:-mb-1">
            {date(item.date)}
          </span>
          <EventItem event={item.event} options={options} inCase />
        </div>
      );
    if (item.type === "request")
      return (
        <div
          key={`r${item.request.id}`}
          className="grid grid-cols-[4.75rem_minmax(0,1fr)_auto] sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] items-start gap-2 border-b py-3"
        >
          <span className="pt-0.5 font-mono text-xs text-muted-foreground">
            {date(item.date)}
          </span>
          <DetailTabLink tab="files" className="text-left">
            <span className="block font-semibold">{item.request.title}</span>
            <span className="text-sm text-muted-foreground">
              {item.request.status === "received"
                ? "Клиентът го качи, прегледай го"
                : "Чакаш от клиента"}
            </span>
          </DetailTabLink>
          <Badge
            variant={
              item.request.status === "received" ? "info-soft" : "warning-soft"
            }
          >
            {item.request.status === "received" ? "За преглед" : "От клиента"}
          </Badge>
        </div>
      );
    return (
      <div
        key={`a${item.act.id}`}
        className="grid grid-cols-[4.75rem_minmax(0,1fr)_auto] sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] items-start gap-2 border-b py-3 opacity-80"
      >
        <span className="pt-0.5 font-mono text-xs text-muted-foreground">
          {date(item.date)}
        </span>
        <DetailTabLink tab="proceedings" className="text-left">
          <span className="block font-semibold">
            {[item.act.kind, item.act.number ? `№ ${item.act.number}` : null]
              .filter(Boolean)
              .join(" ")}
          </span>
          <span className="text-sm text-muted-foreground">
            ЕПЕП · {item.proceeding}
            {item.act.inPowerOn
              ? ` · в сила от ${date(item.act.inPowerOn)}`
              : ""}
          </span>
        </DetailTabLink>
        <Badge variant="neutral-soft">Акт</Badge>
      </div>
    );
  };
  return (
    <div className="grid gap-8">
      <NextUp upcoming={upcoming} today={today} />
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight">
            Какво се случва по {outsideCourt ? "казуса" : "делото"}
          </h2>
          {canManage ? (
            <AddToCalendarMenu
              projectId={projectId}
              proceedings={labelProceedings(proceedings)}
              options={options}
              calendar={calendar}
              today={today}
            />
          ) : null}
        </div>
        {ahead.length || behind.length ? (
          <div className="grid border-t border-ink">
            {ahead.length ? (
              <>
                <p className="border-b py-2 font-mono text-xs tracking-wide text-blue uppercase">
                  Предстои
                </p>
                {ahead.map((item) => row(item))}
              </>
            ) : null}
            {behind.length ? (
              <>
                <p className="border-b py-2 font-mono text-xs tracking-wide text-muted-foreground uppercase">
                  Минало
                </p>
                {behind.map((item) => row(item, true))}
              </>
            ) : null}
          </div>
        ) : (
          <p className="border-y border-t-ink py-4 text-sm text-muted-foreground">
            {outsideCourt
              ? "Още няма нищо по казуса. Добави срок или среща."
              : proceedings.length
                ? "Още няма нищо по делото. Добави срок или заседание, или свържи производството с ЕПЕП от таб „Производства“."
                : "Още няма нищо тук. Добави срок, среща или заседание."}
          </p>
        )}
      </section>
    </div>
  );
}

/** "Срокове": every hearing and deadline of the case, upcoming first, then the past ones. */
export function CaseDeadlines({
  projectId,
  proceedings,
  events,
  options,
  canManage,
  calendar,
  today,
}: {
  projectId: string;
  proceedings: ProceedingView[];
  events: EventView[];
  options: EventFormOptions;
  canManage: boolean;
  calendar: boolean;
  today: string;
}) {
  const { upcoming, past } = splitEvents(events, today);
  const row = (event: EventView, faded = false) => (
    <div
      key={event.id}
      className={cn(eventRowClassName, faded && "opacity-80")}
    >
      <span className="pt-3 font-mono text-xs text-muted-foreground max-sm:-mb-1">
        {event.date.split("-").reverse().join(".")}
      </span>
      <EventItem event={event} options={options} inCase />
    </div>
  );
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">
          Предстоящи{" "}
          <span className="font-mono text-base text-muted-foreground">
            {upcoming.length}
          </span>
        </h2>
        {canManage ? (
          <AddToCalendarMenu
            projectId={projectId}
            proceedings={labelProceedings(proceedings)}
            options={options}
            calendar={calendar}
            today={today}
          />
        ) : null}
      </div>
      {!calendar ? (
        <p className="text-sm text-muted-foreground">
          Включи модул „Календар“ от Настройки → Кантора → Модули, за да водиш
          заседанията и сроковете тук.
        </p>
      ) : upcoming.length ? (
        <div className="-mt-5 grid border-t border-ink">
          {upcoming.map((event) => row(event))}
        </div>
      ) : (
        <p className="-mt-5 border-y py-4 text-sm text-muted-foreground">
          Нищо предстоящо. Добави срок от връчване или заседание с бутона горе.
        </p>
      )}
      {past.length ? (
        <section className="grid gap-3">
          <h2 className="text-xl font-bold tracking-tight">
            Минали{" "}
            <span className="font-mono text-base text-muted-foreground">
              {past.length}
            </span>
          </h2>
          <div className="grid border-t border-ink">
            {past.map((event) => row(event, true))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** "Производства": the case as a folder of proceedings, each with its own court and number, then linked cases. */
export function CaseProceedings({
  projectId,
  caseKind,
  customKind,
  outsideCourt,
  customKinds,
  proceedings,
  links,
  canManage,
  today,
  share,
}: {
  projectId: string;
  caseKind: CaseKind;
  customKind: string | null;
  outsideCourt: boolean;
  customKinds: string[];
  proceedings: ProceedingView[];
  links: CaseLinkItem[];
  canManage: boolean;
  today: string;
  /** "Клиентът вижда заседанията от съда"; null without a linked proceeding or a portal. */
  share: { on: boolean; hasEmail: boolean } | null;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="grid gap-10">
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="mr-auto text-xl font-bold tracking-tight">
            Производства
          </h2>
          {canManage ? (
            <ActionForm
              action={setCaseKindAction}
              success={
                outsideCourt
                  ? "Видът на казуса е запазен"
                  : "Видът на делото е запазен"
              }
              className="flex items-center gap-2 text-sm"
            >
              <input type="hidden" name="projectId" value={projectId} />
              <span className="text-muted-foreground">
                {outsideCourt ? "Вид казус" : "Вид дело"}
              </span>
              <div className="w-56">
                <CaseKindField
                  caseKind={caseKind}
                  customKind={customKind}
                  customKinds={customKinds}
                  outside={outsideCourt}
                  submitOnChange
                  className="h-9"
                />
              </div>
            </ActionForm>
          ) : (
            <span className="text-sm text-muted-foreground">
              {outsideCourt ? "Вид казус" : "Вид дело"}:{" "}
              {caseKindLabel(caseKind, customKind)}
            </span>
          )}
          {canManage && !adding ? (
            <Button
              type="button"
              variant="outline"
              onPress={() => setAdding(true)}
              className="min-h-10 px-4"
            >
              + Добави производство
            </Button>
          ) : null}
        </div>
        {proceedings.length ? (
          <ol className="grid border-t border-ink">
            {proceedings.map((item, index) => (
              <ProceedingRow
                key={item.id}
                item={item}
                index={index}
                canManage={canManage}
                today={today}
              />
            ))}
          </ol>
        ) : (
          <p className="border-y py-4 text-sm text-muted-foreground">
            {outsideCourt
              ? "Казусът е извън съда. Ако стигне до съд, добави производство тук."
              : "Няма производство. Добави го, когато делото е заведено."}
          </p>
        )}
        {share ? (
          <ShareHearings
            projectId={projectId}
            on={share.on}
            hasEmail={share.hasEmail}
            canManage={canManage}
          />
        ) : null}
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
                          : proceedings.at(-1)!.instance === "other"
                            ? "first"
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
                      proceedings.findLast((item) => item.status === "pending")
                        ?.id ?? ""
                    }
                    className="h-11"
                    options={[
                      ...labelProceedings(proceedings)
                        .filter((item) =>
                          proceedings.some(
                            (row) =>
                              row.id === item.id && row.status === "pending",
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
          ) : null
        ) : null}
      </section>
      <CaseLinks projectId={projectId} links={links} canManage={canManage} />
    </div>
  );
}

function ProceedingRow({
  item,
  index,
  canManage,
  today,
}: {
  item: ProceedingView;
  index: number;
  canManage: boolean;
  today: string;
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
                label: proceedingStatusLabel(value, item.instance),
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
            (item.instance === "other" ? "Без входящ номер" : "Без номер")}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={proceedingBadge[item.status]}>
          {proceedingStatusLabel(item.status, item.instance)}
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
      {item.epep.linked || item.epep.filing || item.instance !== "other" ? (
        open || !item.epep.linked ? (
          <EpepLink
            proceedingId={item.id}
            epep={item.epep}
            canManage={canManage}
            today={today}
          />
        ) : null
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
/** The next hearing and the next deadline in large type; nothing when neither is ahead. */
export function NextUp({
  upcoming,
  today,
}: {
  upcoming: EventView[];
  today: string;
}) {
  const hearing = upcoming.find((event) => event.kind === "hearing");
  const deadline = upcoming.find((event) => event.kind === "deadline");
  const items = [
    hearing
      ? { label: "Следващо заседание", event: hearing, late: false }
      : null,
    deadline ? { label: "Следващ срок", event: deadline, late: true } : null,
  ].filter((item) => item !== null);
  if (!items.length) return null;
  return (
    <section
      aria-label="Следващо по делото"
      className="grid border border-ink bg-card sm:auto-cols-fr sm:grid-flow-col"
    >
      {items.map(({ label, event, late }, index) => (
        <div
          key={label}
          className={cn(
            "grid min-w-0 gap-1 px-5 py-4",
            index > 0 && "border-t border-ink sm:border-t-0 sm:border-l",
          )}
        >
          <span
            className={cn(
              "font-mono text-xs tracking-wide uppercase",
              late ? "text-late-ink" : "text-muted-foreground",
            )}
          >
            {label} · {inDays(event.date, today)}
          </span>
          <span className="text-2xl font-bold tracking-tight">
            {shortDay.format(new Date(`${event.date}T12:00:00Z`))}
            {event.time ? ` · ${event.time}` : ""}
          </span>
          <span className="truncate text-sm text-muted-foreground">
            {[event.title, event.proceedingLabel].filter(Boolean).join(" · ")}
          </span>
        </div>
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
