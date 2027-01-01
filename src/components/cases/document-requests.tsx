"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import type { DocumentRequestStatus } from "@/db/schema";
import {
  acceptDocumentRequestAction,
  cancelDocumentRequestAction,
  createDocumentRequestAction,
  returnDocumentRequestAction,
} from "@/modules/document-requests/actions";
import { cn } from "@/lib/utils";

export type DocumentRequestItem = {
  id: string;
  title: string;
  note: string | null;
  dueOn: string | null;
  status: DocumentRequestStatus;
  returnReason: string | null;
  documentId: string | null;
  documentName: string | null;
};

const statusText: Record<DocumentRequestStatus, string> = {
  open: "Чакаме клиента",
  received: "За преглед",
  accepted: "Приет",
  cancelled: "Отменен",
};

const showDay = (date: string) => date.split("-").reverse().join(".");

/**
 * "Документи от клиента": what the lawyer asked the client for. The client uploads each one in the
 * portal; here it is accepted or sent back with the reason.
 */
export function DocumentRequests({
  projectId,
  requests,
  canManage,
  hasClient,
  today,
}: {
  projectId: string;
  requests: DocumentRequestItem[];
  canManage: boolean;
  hasClient: boolean;
  today: string;
}) {
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const live = requests.filter(
    (item) => item.status === "open" || item.status === "received",
  );
  const done = requests.filter((item) => item.status === "accepted");
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">
          Документи от клиента
        </h2>
        {canManage && !adding ? (
          <Button
            type="button"
            variant="outline"
            onPress={() => setAdding(true)}
            className="min-h-10 px-4"
          >
            Поискай документ
          </Button>
        ) : null}
      </div>
      {adding ? (
        <ActionForm
          action={createDocumentRequestAction}
          success="Заявката е изпратена"
          onSuccess={() => setAdding(false)}
          className="grid gap-3 border border-ink p-4"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <label className="grid gap-1.5 text-sm font-medium">
            Какво ти трябва (по един документ на ред)
            <Textarea
              name="titles"
              required
              rows={3}
              maxLength={2000}
              placeholder={"Нотариален акт\nУдостоверение за наследници"}
              className="min-h-24"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Указания за клиента
            <Input
              name="note"
              maxLength={2000}
              placeholder="Копие от всички страници, може и снимка"
              className="h-11"
            />
          </label>
          <div className="grid gap-1.5 text-sm font-medium">
            До кога
            <DatePicker
              name="dueOn"
              min={today}
              aria-label="До кога"
              className="h-11"
            />
          </div>
          {hasClient ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="notify"
                defaultChecked
                className="size-4 accent-primary"
              />
              Изпрати имейл на клиента с линк към портала
            </label>
          ) : (
            <p className="text-sm text-warn">
              Клиентът още няма личен линк към делото, затова няма да получи
              имейл. Заявката ще го чака в портала, щом му изпратиш линк.
            </p>
          )}
          <div className="flex gap-2">
            <ActionSubmit className="h-10">Изпрати заявката</ActionSubmit>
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
      ) : null}
      {live.length ? (
        <ul className="grid border-t border-ink">
          {live.map((item) => (
            <RequestRow
              key={item.id}
              item={item}
              canManage={canManage}
              today={today}
            />
          ))}
        </ul>
      ) : !adding ? (
        <p className="border-y py-4 text-sm text-muted-foreground">
          Не чакаш документи от клиента.
        </p>
      ) : null}
      {done.length ? (
        <div className="grid gap-1">
          <Button
            type="button"
            variant="ghost"
            onPress={() => setShowDone((value) => !value)}
            className="h-9 justify-self-start px-0 text-sm text-muted-foreground"
          >
            {showDone ? "Скрий приетите" : `Приети (${done.length})`}
          </Button>
          {showDone ? (
            <ul className="grid border-t">
              {done.map((item) => (
                <RequestRow
                  key={item.id}
                  item={item}
                  canManage={false}
                  today={today}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function RequestRow({
  item,
  canManage,
  today,
}: {
  item: DocumentRequestItem;
  canManage: boolean;
  today: string;
}) {
  const [returning, setReturning] = useState(false);
  const late = item.status === "open" && item.dueOn && item.dueOn < today;
  return (
    <li className="grid gap-2 border-b py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <b className="font-medium">{item.title}</b>
        <span
          className={cn(
            "border px-1.5 font-mono text-3xs uppercase",
            item.status === "received"
              ? "border-warn text-warn"
              : item.status === "accepted"
                ? "border-ok text-ok"
                : "border-blue text-blue",
          )}
        >
          {statusText[item.status]}
        </span>
      </div>
      {item.note ? <p className="text-muted-foreground">{item.note}</p> : null}
      {item.dueOn && item.status === "open" ? (
        <p className={late ? "font-medium text-late" : "text-muted-foreground"}>
          До {showDay(item.dueOn)}
          {late ? " · просрочено" : ""}
        </p>
      ) : null}
      {item.returnReason && item.status === "open" ? (
        <p className="text-warn">Върнато: {item.returnReason}</p>
      ) : null}
      {item.documentId && item.status !== "open" ? (
        <a
          href={`/api/documents/${item.documentId}`}
          target="_blank"
          rel="noreferrer"
          className="w-fit font-medium underline underline-offset-2"
        >
          {item.documentName ?? "Отвори документа"}
        </a>
      ) : null}
      {canManage ? (
        returning ? (
          <ActionForm
            action={returnDocumentRequestAction}
            success="Върнато на клиента"
            onSuccess={() => setReturning(false)}
            className="grid gap-2"
          >
            <input type="hidden" name="requestId" value={item.id} />
            <Input
              name="reason"
              required
              maxLength={1000}
              aria-label="Какво не е наред"
              placeholder="Липсва втората страница"
              className="h-10"
            />
            <div className="flex gap-2">
              <ActionSubmit className="h-9 px-3 text-sm">Върни</ActionSubmit>
              <Button
                type="button"
                variant="outline"
                onPress={() => setReturning(false)}
                className="h-9 px-3 text-sm"
              >
                Откажи
              </Button>
            </div>
          </ActionForm>
        ) : (
          <div className="flex flex-wrap gap-2">
            {item.status === "received" ? (
              <>
                <ActionForm
                  action={acceptDocumentRequestAction}
                  success="Приет"
                >
                  <input type="hidden" name="requestId" value={item.id} />
                  <ActionSubmit className="h-8 px-2 text-sm">
                    Приеми
                  </ActionSubmit>
                </ActionForm>
                <Button
                  type="button"
                  variant="outline"
                  onPress={() => setReturning(true)}
                  className="h-8 px-2 text-sm"
                >
                  Върни с причина
                </Button>
              </>
            ) : null}
            <ConfirmDialog
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 border-transparent px-2 text-sm text-muted-foreground"
                >
                  Не е нужен
                </Button>
              }
              title="Да отменя ли заявката?"
              description={`Клиентът спира да вижда, че чакаш „${item.title}“.`}
              confirmLabel="Отмени заявката"
              action={cancelDocumentRequestAction}
              fields={{ requestId: item.id }}
              success="Заявката е отменена"
            />
          </div>
        )
      ) : null}
    </li>
  );
}
