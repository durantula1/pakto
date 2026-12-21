"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { dateOnly } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  mergeFeatureRequestAction,
  unmergeFeatureRequestAction,
  updateFeatureRequestAction,
} from "@/modules/feature-requests/admin-actions";
import {
  featureRequestStatuses,
  moduleLabels,
  requestCode,
  statusLabels,
  type FeatureRequestStatus,
} from "@/modules/feature-requests/labels";
import type { AdminRequestDetail } from "@/modules/feature-requests/queries";

const label =
  "font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase";

/** The admin's side panel for one request: status, date, answer, release text, private note and merging. */
export function AdminRequestPanel({
  request,
  closeHref,
}: {
  request: AdminRequestDetail;
  closeHref: string;
}) {
  const [status, setStatus] = useState<FeatureRequestStatus>(request.status);
  const merged = Boolean(request.mergedInto);

  return (
    <aside className="flex flex-col gap-4 self-start border border-ink bg-background p-5 xl:sticky xl:top-20">
      <div className="flex items-start justify-between gap-3">
        <span className="font-mono text-sm text-muted-foreground">
          {requestCode(request.number)} · {request.organizationName}
        </span>
        <Link href={closeHref} scroll={false} aria-label="Затвори">
          <X className="size-5" />
        </Link>
      </div>
      <div>
        <h2 className="text-xl leading-tight font-bold tracking-[-0.02em]">
          {request.title}
        </h2>
        <p className="mt-2 text-sm whitespace-pre-line">{request.body}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          {request.authorName}
          {request.authorEmail ? ` · ${request.authorEmail}` : ""} ·{" "}
          {moduleLabels[request.module]}
        </p>
        {request.hasImage ? (
          <a
            href={`/api/feature-requests/${request.id}/image`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm text-blue underline"
          >
            Снимка към заявката
          </a>
        ) : null}
      </div>

      {request.mergedInto ? (
        <div className="border border-ink p-3 text-sm">
          Свързана с{" "}
          <Link
            href={`/app/admin/requests?id=${request.mergedInto.id}`}
            className="font-semibold underline"
          >
            {requestCode(request.mergedInto.number)} {request.mergedInto.title}
          </Link>
          . Статусът, срокът и отговорът идват от нея.
          <ActionForm
            action={unmergeFeatureRequestAction}
            success="Заявката е разделена"
            className="mt-2"
          >
            <input type="hidden" name="requestId" value={request.id} />
            <ActionSubmit variant="outline">Раздели</ActionSubmit>
          </ActionForm>
        </div>
      ) : null}
      {request.merged.length ? (
        <div className="border border-ink p-3 text-sm">
          <p className="font-semibold">
            Още {request.merged.length}{" "}
            {request.merged.length === 1 ? "фирма иска" : "фирми искат"} това
          </p>
          <ul className="mt-1 text-xs text-muted-foreground">
            {request.merged.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/app/admin/requests?id=${item.id}`}
                  className="underline"
                >
                  {requestCode(item.number)}
                </Link>{" "}
                · {item.organizationName} · „{item.title}“
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">
            Промените тук важат и за тях; всяка фирма получава известие.
          </p>
        </div>
      ) : null}

      {!merged ? (
        <ActionForm
          action={updateFeatureRequestAction}
          success="Запазено, фирмата е известена"
          className="flex flex-col gap-4"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Статус</legend>
            <div className="flex flex-wrap border border-ink">
              {featureRequestStatuses.map((value) => (
                <label
                  key={value}
                  className="cursor-pointer border-ink px-2.5 py-1.5 text-sm select-none not-last:border-r has-checked:bg-ink has-checked:text-paper has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                >
                  <input
                    type="radio"
                    name="status"
                    value={value}
                    checked={status === value}
                    onChange={() => setStatus(value)}
                    className="sr-only"
                  />
                  {statusLabels[value]}
                </label>
              ))}
            </div>
          </fieldset>
          {status === "planned" || status === "in_progress" ? (
            <Field>
              <FieldLabel htmlFor="request-due">Срок</FieldLabel>
              <Input
                id="request-due"
                type="date"
                name="dueOn"
                defaultValue={request.dueOn ?? ""}
                className="h-10 font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Празно = днес + 30 дни. Фирмата вижда точната дата.
              </p>
            </Field>
          ) : (
            <input type="hidden" name="dueOn" value={request.dueOn ?? ""} />
          )}
          <Field>
            <FieldLabel htmlFor="request-reply">Отговор към фирмата</FieldLabel>
            <Textarea
              id="request-reply"
              name="reply"
              maxLength={2000}
              defaultValue={request.reply ?? ""}
              placeholder="Какво ще направим и кога. Фирмата вижда само този текст."
              className="min-h-24"
            />
          </Field>
          <div
            className={cn(
              "flex flex-col gap-3",
              status !== "released" && "hidden",
            )}
          >
            <Field>
              <FieldLabel htmlFor="request-release-title">
                Име на функцията
              </FieldLabel>
              <Input
                id="request-release-title"
                name="releaseTitle"
                maxLength={120}
                defaultValue={request.releaseTitle ?? ""}
                placeholder={request.title}
                className="h-10"
              />
            </Field>
            <Checkbox
              name="releasePrivate"
              value="on"
              defaultSelected={request.releasePrivate}
            >
              Само за тази фирма (без „Какво ново“ за другите)
            </Checkbox>
            <Field>
              <FieldLabel htmlFor="request-release-where">
                Къде е (по желание)
              </FieldLabel>
              <Input
                id="request-release-where"
                name="releaseWhere"
                maxLength={300}
                defaultValue={request.releaseWhere ?? ""}
                placeholder="Плащания → бутон „Изтегли“ → Excel"
                className="h-10"
              />
              <p className="text-xs text-muted-foreground">
                Влиза в имейла до фирмата и, ако не е само за нея, в „Какво
                ново“ за всички потребители.
              </p>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="request-note">Бележка само за мен</FieldLabel>
            <Textarea
              id="request-note"
              name="internalNote"
              maxLength={2000}
              defaultValue={request.internalNote ?? ""}
              className="min-h-16"
            />
          </Field>
          <ActionSubmit>
            {status === "released" && request.status !== "released"
              ? "Пусни и извести фирмата"
              : "Запази и извести фирмата"}
          </ActionSubmit>
        </ActionForm>
      ) : null}

      {!merged && !request.merged.length && request.mergeTargets.length ? (
        <ActionForm
          action={mergeFeatureRequestAction}
          success="Заявките са свързани"
          className="flex flex-col gap-2 border-t border-hairline pt-4"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <label htmlFor="merge-target" className="text-sm font-medium">
            Същото като друга заявка?
          </label>
          <select
            id="merge-target"
            name="targetId"
            required
            defaultValue=""
            className="h-10 border border-ink bg-card px-2 text-sm"
          >
            <option value="" disabled>
              Избери основната заявка
            </option>
            {request.mergeTargets.map((target) => (
              <option key={target.id} value={target.id}>
                {requestCode(target.number)} · {target.organizationName} ·{" "}
                {target.title}
              </option>
            ))}
          </select>
          <ActionSubmit variant="outline">Обедини</ActionSubmit>
        </ActionForm>
      ) : null}
      <p className={label}>
        Получена {dateOnly.format(new Date(request.createdAt))}
      </p>
    </aside>
  );
}
