"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { type EventFormOptions } from "@/components/calendar/event-form";
import {
  EventItem,
  NewEventButton,
  type EventView,
} from "@/components/calendar/event-sheet";
import { DeadlineCalculator } from "@/components/cases/deadline-calculator";
import { CaseLinks, type CaseLinkItem } from "@/components/cases/case-links";
import { CaseParties } from "@/components/cases/case-parties";
import {
  DocumentRequests,
  type DocumentRequestItem,
} from "@/components/cases/document-requests";
import { InterestCalculator } from "@/components/cases/interest-calculator";
import type { LegalRate } from "@/lib/legal-interest";
import type { CasePartiesData } from "@/modules/cases/party-queries";
import { EpepLink, type EpepView } from "@/components/cases/epep-link";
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
import { cn } from "@/lib/utils";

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
  rates,
  canSaveNotes,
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
  rates: LegalRate[];
  canSaveNotes: boolean;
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
    // Large screens: proceedings on the left; deadlines, parties and linked cases in a column on the
    // right, so all of them are in view without scrolling. Phones: one column, deadlines first.
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <aside className="grid min-w-0 gap-8 lg:order-2">
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight">
              Заседания и срокове
            </h2>
            <div className="flex flex-wrap gap-2">
              <DeadlineCalculator
                projectId={projectId}
                proceedings={labelled}
                today={today}
                calendar={calendar}
              />
              <InterestCalculator
                projectId={projectId}
                rates={rates}
                today={today}
                canSave={canSaveNotes}
              />
              {calendar ? (
                <NewEventButton
                  options={options}
                  defaults={{
                    projectId,
                    proceedingId: labelled.at(-1)?.id ?? null,
                    date: today,
                  }}
                  label="Ново събитие"
                  variant="outline"
                />
              ) : null}
            </div>
          </div>
          {!calendar ? (
            <p className="text-sm text-muted-foreground">
              Включи модул „Календар“ от Настройки → Фирма → Модули, за да водиш
              заседанията и сроковете тук.
            </p>
          ) : null}
          {upcoming.length ? (
            <div className="grid border-t border-ink">
              {(allUpcoming ? upcoming : upcoming.slice(0, 5)).map((event) => (
                <div
                  key={event.id}
                  className="grid grid-cols-[6.5rem_1fr] items-start gap-2"
                >
                  <span className="pt-3 font-mono text-xs text-muted-foreground">
                    {event.date.split("-").reverse().join(".")}
                  </span>
                  <EventItem event={event} options={options} />
                </div>
              ))}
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

        <DocumentRequests
          projectId={projectId}
          requests={requests}
          canManage={canManage}
          hasClient={hasClient}
          today={today}
        />

        <CaseParties
          projectId={projectId}
          parties={parties.parties}
          client={parties.client}
          alerts={parties.alerts}
          canManage={canManage}
        />

        <CaseLinks projectId={projectId} links={links} canManage={canManage} />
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
                <div className="w-48">
                  <FormSelect
                    name="caseKind"
                    aria-label="Вид на делото"
                    defaultValue={caseKind}
                    submitOnChange
                    className="h-9"
                    options={(Object.keys(caseKindLabels) as CaseKind[]).map(
                      (kind) => ({ value: kind, label: caseKindLabels[kind] }),
                    )}
                  />
                </div>
              </ActionForm>
            ) : (
              <span className="text-sm text-muted-foreground">
                {caseKindLabels[caseKind]}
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
            ) : (
              <Button
                type="button"
                variant="outline"
                onPress={() => setAdding(true)}
                className="justify-self-start"
              >
                + Ново производство
              </Button>
            )
          ) : null}
        </section>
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
        <span
          className={cn(
            "border px-1.5 font-mono text-3xs uppercase",
            item.status === "pending"
              ? "border-blue text-blue"
              : item.status === "suspended"
                ? "border-warn text-warn"
                : item.status === "decided"
                  ? "border-ok text-ok"
                  : "border-border text-muted-foreground",
          )}
        >
          {proceedingStatusLabels[item.status]}
        </span>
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
