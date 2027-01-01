"use client";

import Link from "next/link";
import { useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormSelect } from "@/components/ui/form-select";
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

/** The admin's page for one request, what the company wrote beside what we do with it: status, date, answer, release text, private note and merging. */
export function AdminRequestPanel({
  request,
}: {
  request: AdminRequestDetail;
}) {
  const [status, setStatus] = useState<FeatureRequestStatus>(request.status);
  const merged = Boolean(request.mergedInto);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <p className="whitespace-pre-line wrap-anywhere">{request.body}</p>
          <p className="mt-3 text-sm wrap-anywhere text-muted-foreground">
            {request.authorName}
            {request.authorEmail ? ` · ${request.authorEmail}` : ""} ·{" "}
            {moduleLabels[request.module]} ·{" "}
            {dateOnly.format(new Date(request.createdAt))}
          </p>
          {request.hasImage ? (
            <a
              href={`/api/feature-requests/${request.id}/image`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private file served by an access-checked route */}
              <img
                src={`/api/feature-requests/${request.id}/image`}
                alt="Снимка към заявката"
                className="max-h-96 border border-hairline"
              />
            </a>
          ) : null}
        </div>

        {request.mergedInto ? (
          <div className="border border-ink p-3 text-sm">
            Свързана с{" "}
            <Link
              href={`/app/admin/requests/${request.mergedInto.id}`}
              className="font-semibold underline"
            >
              {requestCode(request.mergedInto.number)}{" "}
              {request.mergedInto.title}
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
                    href={`/app/admin/requests/${item.id}`}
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
      </div>
      <div className="flex min-w-0 flex-col gap-4 empty:hidden">
        {!merged ? (
          <ActionForm
            action={updateFeatureRequestAction}
            success="Запазено, фирмата е известена"
            className="flex flex-col gap-4 border border-ink p-4 sm:p-5"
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
              <FieldLabel htmlFor="request-reply">
                Отговор към фирмата
              </FieldLabel>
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
              <FieldLabel htmlFor="request-note">
                Бележка само за мен
              </FieldLabel>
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
            className="flex flex-col gap-2 border border-ink p-4 sm:p-5"
          >
            <input type="hidden" name="requestId" value={request.id} />
            <label htmlFor="merge-target" className="text-sm font-medium">
              Същото като друга заявка?
            </label>
            <FormSelect
              id="merge-target"
              name="targetId"
              aria-label="Основната заявка"
              placeholder="Избери основната заявка"
              wrapOptions
              options={request.mergeTargets.map((target) => ({
                value: target.id,
                label: `${requestCode(target.number)} · ${target.organizationName} · ${target.title}`,
              }))}
            />
            <ActionSubmit variant="outline">Обедини</ActionSubmit>
          </ActionForm>
        ) : null}
      </div>
    </div>
  );
}
