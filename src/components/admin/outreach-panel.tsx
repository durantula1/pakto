"use client";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { cn } from "@/lib/utils";
import {
  checkOutreachMailboxAction,
  importOutreachRecipientsAction,
  pauseOutreachAction,
  saveOutreachSettingsAction,
  startOutreachAction,
} from "@/modules/outreach/actions";
import type { OutreachCampaignOverview } from "@/modules/outreach/queries";

const label =
  "font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase";

function formatCheck(date: Date | null) {
  if (!date) return "още не е проверявана";
  return new Intl.DateTimeFormat("bg-BG", {
    timeZone: "Europe/Sofia",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** One campaign: counters, start/pause, the daily limit, the letter's text, the mailbox check and the list import. */
export function OutreachPanel({
  overview,
}: {
  overview: OutreachCampaignOverview;
}) {
  const { campaign } = overview;
  const running = campaign.status === "running";
  const kpis: { label: string; value: string; className?: string }[] = [
    {
      label: "Изпратени",
      value: String(overview.sent + overview.bounced + overview.unsub),
    },
    { label: "Остават", value: String(overview.pending) },
    {
      label: "Върнати",
      value: `${overview.bounced} · ${(overview.bounceShare * 100).toFixed(1)}%`,
      className:
        overview.bounceShare > 0.1 ? "bg-late-tint text-late" : undefined,
    },
    { label: "Отписани", value: String(overview.unsub) },
    { label: "Днес", value: `${overview.today} / ${campaign.dailyLimit}` },
  ];

  return (
    <section className="flex flex-col gap-5">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 border border-ink p-4",
          running
            ? "bg-ok-tint"
            : campaign.stopReason
              ? "bg-late-tint"
              : "bg-background",
        )}
      >
        <div className="max-w-prose">
          <p className="text-lg font-bold">
            {running ? "Върви" : "Спряна"} · {campaign.name}
          </p>
          <p className="mt-1 text-sm">
            {running
              ? overview.inWindowNow
                ? `Изпраща се по едно писмо на около минута до ${campaign.dailyLimit} на ден. Остават около ${overview.daysLeft} дни (пон–съб).`
                : `Изчаква: от понеделник до събота, от ${campaign.windowStartHour}:00 до ${campaign.windowEndHour}:00 (София).`
              : (campaign.stopReason ??
                (campaign.startAfter
                  ? "Ще тръгне сама, когато предишната кампания изпрати целия си списък."
                  : "Нищо не се изпраща, докато не я пуснеш."))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {running ? (
            <ActionForm
              action={pauseOutreachAction}
              success="Кампанията е спряна"
            >
              <input type="hidden" name="campaignId" value={campaign.id} />
              <ActionSubmit variant="outline">Спри</ActionSubmit>
            </ActionForm>
          ) : (
            <ActionForm
              action={startOutreachAction}
              success="Кампанията е пусната"
            >
              <input type="hidden" name="campaignId" value={campaign.id} />
              <ActionSubmit>Пусни</ActionSubmit>
            </ActionForm>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 border border-ink sm:grid-cols-5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className={cn(
              "border-ink px-4 py-3 not-last:border-r max-sm:even:border-r-0 max-sm:[&:nth-child(-n+4)]:border-b",
              kpi.className,
            )}
          >
            <dt className={label}>{kpi.label}</dt>
            <dd className="mt-1 text-2xl font-extrabold tracking-[-0.03em]">
              {kpi.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-2">
        <ActionForm
          action={saveOutreachSettingsAction}
          success="Запазено"
          className="flex flex-col gap-4 border border-ink p-5"
        >
          <input type="hidden" name="campaignId" value={campaign.id} />
          <h2 className="text-lg font-bold">Настройки и писмо</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field>
              <FieldLabel htmlFor="outreach-limit">На ден</FieldLabel>
              <Input
                id="outreach-limit"
                name="dailyLimit"
                type="number"
                min={1}
                max={3000}
                defaultValue={campaign.dailyLimit}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="outreach-from">От час</FieldLabel>
              <Input
                id="outreach-from"
                name="windowStartHour"
                type="number"
                min={0}
                max={23}
                defaultValue={campaign.windowStartHour}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="outreach-to">До час</FieldLabel>
              <Input
                id="outreach-to"
                name="windowEndHour"
                type="number"
                min={1}
                max={24}
                defaultValue={campaign.windowEndHour}
                required
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Часовете са по София, пращане от понеделник до събота. Лимитът се
            дели с писмата на самото приложение (кодове, покани) през същата
            поща.
          </p>
          <Field>
            <FieldLabel htmlFor="outreach-subject">Тема</FieldLabel>
            <Input
              id="outreach-subject"
              name="subject"
              maxLength={200}
              defaultValue={campaign.subject}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="outreach-body">Текст</FieldLabel>
            <Textarea
              id="outreach-body"
              name="body"
              className="min-h-64 font-mono text-xs"
              maxLength={10000}
              defaultValue={campaign.body}
              required
            />
          </Field>
          <ActionSubmit>Запази</ActionSubmit>
        </ActionForm>

        <div className="flex flex-col gap-5 self-start">
          <div className="flex flex-col gap-3 border border-ink p-5">
            <h2 className="text-lg font-bold">Пощата</h2>
            <p className="text-sm">
              Върнатите писма и отговорите „Не“ се четат от входящата кутия на
              info@ всеки час. Последна проверка:{" "}
              {formatCheck(campaign.lastCheckAt)}.
            </p>
            <ActionForm
              action={checkOutreachMailboxAction}
              success="Пощата е проверена"
            >
              <input type="hidden" name="campaignId" value={campaign.id} />
              <ActionSubmit variant="outline">Провери сега</ActionSubmit>
            </ActionForm>
          </div>
          <ActionForm
            action={importOutreachRecipientsAction}
            success="Списъкът е качен"
            className="flex flex-col gap-3 border border-ink p-5"
          >
            <input type="hidden" name="campaignId" value={campaign.id} />
            <h2 className="text-lg font-bold">Качи списък</h2>
            <p className="text-sm">
              CSV с колони name,email,status,sent_date. Статусите се запазват, а
              адреси, които вече са в кампанията, не се променят.
            </p>
            <Input name="file" type="file" accept=".csv,text/csv" required />
            <ActionSubmit variant="outline">Качи</ActionSubmit>
          </ActionForm>
        </div>
      </div>
    </section>
  );
}
