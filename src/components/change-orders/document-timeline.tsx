import Link from "next/link";
import { Download } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DocumentStatusBadge } from "@/components/change-orders/document-status-badge";
import { DownloadLink } from "@/components/workspace/download-tray";
import { EmptyResult } from "@/components/workspace/page/empty-result";
import { cn } from "@/lib/utils";
import { formatAmount } from "@/lib/money";
import { currencySymbol } from "@/lib/money";
import { eventDetail } from "@/modules/change-orders/event-detail";
import { dateWithTime } from "@/lib/dates";

export const eventLabels: Record<string, string> = {
  change_created: "Създадена чернова",
  offer_created: "Създадена чернова",
  revision_sent: "Изпратена към клиента",
  revision_created: "Създадена нова версия",
  revision_withdrawn: "Изпратената версия е оттеглена за корекция",
  revision_viewed: "Клиентът я отвори",
  revision_expired: "Срокът за решение изтече",
  client_reminded: "Изпратено напомняне към клиента",
  decision_approved: "Одобрена от клиента",
  agreement_recorded: "Отбелязана като договорена",
  decision_declined: "Отказана от клиента",
  changes_requested: "Клиентът поиска промяна",
  decision_changes_requested: "Клиентът поиска промяна",
  decision_disputed: "Клиентът оспори решението",
  decision_dispute_resolved: "Оспорването е отбелязано като уредено",
  portal_staff_session_blocked:
    "Служител опита да реши вместо клиента. Действието е спряно.",
  attachment_added: "Прикачен файл",
  attachment_removed: "Премахнат файл",
  revision_canceled: "Новата версия е оттеглена; в сила остава одобрената",
  document_canceled: "Анулирана",
  milestone_added: "Добавен етап",
  milestone_moved: "Преместен етап",
  milestone_removed: "Премахнат етап",
  milestone_status_changed: "Обновен етап",
  milestones_from_offer_schedule: "Етапите от графика получиха дати",
  payment_reminded: "Изпратено напомняне за плащане",
  payment_received: "Записано плащане",
  payment_corrected: "Коригирано плащане",
  fees_sent: "Хонорарът е изпратен за потвърждение",
  fees_confirmed: "Клиентът потвърди хонорара",
  payment_assigned: "Плащане отнесено към офертата",
  payment_plan_created: "Платежният план е създаден от условията",
  acceptance_requested: "Поискано приемане на работата",
  acceptance_accepted: "Клиентът прие работата",
  acceptance_issues: "Клиентът изпрати забележки",
  stage_acceptance_requested: "Поискано приемане на етап",
  stage_acceptance_accepted: "Клиентът прие етап",
  stage_acceptance_issues: "Клиентът изпрати забележки по етап",
  stage_acceptance_recorded: "Етапът е отбелязан като приет",
  choice_asked: "Клиентът е попитан за избор",
  choice_answered: "Клиентът направи избор",
  choice_recorded: "Отбелязан избор на клиента",
  choice_canceled: "Въпросът към клиента е отменен",
  work_status_changed: "Обновен статус на работата",
  contact_verified: "Клиентът потвърди имейла си",
  contact_email_changed: "Клиентът смени имейла си",
  portal_session_created: "Клиентът отвори портала",
  approver_changed: "Сменен одобряващ",
  payment_claimed: "Клиентът отбеляза плащане",
  payment_disputed: "Клиентът оспори плащане",
  payment_claim_rejected: "Фирмата още не потвърди платеното от клиента",
  client_merged: "Клиентът е обединен с повтарящ се запис",
  client_anonymized: "Клиентът е анонимизиран",
  client_message: "Съобщение от клиента",
  contact_added: "Добавен контакт",
  contact_removed: "Премахнат контакт",
  contact_updated: "Обновен контакт",
  contact_verification_reset: "Нулирано потвърждение на имейла",
  payment_dispute_resolved: "Оспорването на плащане е уредено",
  payment_plan_adjusted: "Платежният план е коригиран",
  payment_plan_review: "Платежният план чака преглед",
  portal_links_resent: "Линковете към портала са изпратени отново",
  project_created: "Създаден проект",
  project_updated: "Обновени данни на проекта",
  project_completed: "Проектът е приключен",
  project_reopened: "Проектът е отворен отново",
  project_archived: "Проектът е архивиран",
  project_restored: "Проектът е върнат от архива",
};

/** A law firm's words for the same events, plus the events only a case has. */
export const legalEventLabels: Record<string, string> = {
  project_created: "Създадено дело",
  project_updated: "Обновени данни на делото",
  project_completed: "Делото е приключено",
  project_reopened: "Делото е отворено отново",
  project_archived: "Делото е архивирано",
  project_restored: "Делото е върнато от архива",
  calendar_event_created: "Добавено заседание или срок",
  calendar_event_postponed: "Отложено заседание",
  proceeding_added: "Добавено производство",
  document_uploaded: "Качен документ",
  client_document_uploaded: "Клиентът изпрати документ",
  document_requested: "Поискан документ от клиента",
  payment_received: "Записано плащане по хонорар",
  registry_change: "Промяна в Търговския регистър",
};

export function timelineLabel(eventType: string, legal: boolean) {
  return (
    (legal ? legalEventLabels[eventType] : undefined) ??
    eventLabels[eventType] ??
    eventType
  );
}

/** Events worth a colored dot: the client's decisions and disputes. */
const eventTones: Record<string, string> = {
  decision_approved: "bg-ok",
  agreement_recorded: "bg-ok",
  decision_declined: "bg-late",
  decision_changes_requested: "bg-warn",
  changes_requested: "bg-warn",
  decision_disputed: "bg-late",
  decision_dispute_resolved: "bg-ok",
  revision_expired: "bg-late",
  acceptance_accepted: "bg-ok",
  acceptance_issues: "bg-late",
  stage_acceptance_accepted: "bg-ok",
  stage_acceptance_recorded: "bg-ok",
  stage_acceptance_issues: "bg-late",
  document_canceled: "bg-late",
};

const dateTime = (value: Date) => dateWithTime.format(value);

export function DocumentTimeline({
  changeOrderId,
  approvedRevisionId,
  revisions,
  events,
  olderEventsHref,
  latestEventsHref,
}: {
  changeOrderId: string;
  approvedRevisionId: number | null;
  revisions: Array<{
    id: number;
    revisionNumber: number;
    status: string;
    frozenAt: Date | null;
    total: string;
    currency: string;
  }>;
  events: Array<{
    id: number;
    eventType: string;
    createdAt: Date;
    metadata?: unknown;
  }>;
  olderEventsHref: string | null;
  latestEventsHref: string | null;
}) {
  const frozen = revisions.filter((revision) => revision.frozenAt);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Версии</CardTitle>
        </CardHeader>
        <CardContent>
          {frozen.length ? (
            <ul className="divide-y">
              {frozen.map((revision) => (
                <li
                  key={revision.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <span className="font-medium">
                      Версия {revision.revisionNumber}
                    </span>
                    {/* An earlier approval stays in the history; only the latest one is in force. */}
                    <DocumentStatusBadge
                      status={
                        revision.status === "approved" &&
                        revision.id !== approvedRevisionId
                          ? "superseded"
                          : revision.status
                      }
                    />
                    {revision.id === approvedRevisionId ? (
                      <span className="text-xs text-muted-foreground">
                        в сила
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-3 text-sm">
                    <span className="tabular-nums text-muted-foreground">
                      {formatAmount(revision.total)}{" "}
                      {currencySymbol(revision.currency)}
                    </span>
                    <DownloadLink
                      href={`/api/changes/${changeOrderId}/pdf?revision=${revision.id}`}
                      label={`PDF · версия ${revision.revisionNumber}`}
                      className="inline-flex items-center gap-1 font-medium text-blue hover:underline"
                    >
                      <Download className="size-3.5" /> PDF
                    </DownloadLink>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyResult title="Още няма изпратена версия." />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Събития</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {latestEventsHref ? (
            <Link
              href={latestEventsHref}
              className="text-sm font-medium text-blue hover:underline"
            >
              Към най-новите събития
            </Link>
          ) : null}
          {events.length ? (
            <ol>
              {events.map((event, index) => (
                <li
                  key={event.id}
                  className="relative flex gap-3 pb-4 last:pb-0"
                >
                  {index < events.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-4 left-[0.3125rem] h-full w-px bg-border"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative mt-1.5 size-2.5 shrink-0",
                      eventTones[event.eventType] ?? "bg-muted-foreground/50",
                    )}
                  />
                  <div>
                    <p className="text-sm font-medium">
                      {eventLabels[event.eventType] ?? event.eventType}
                    </p>
                    {eventDetail(event) ? (
                      <p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted-foreground">
                        „{eventDetail(event)}“
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {dateTime(event.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyResult title="Няма събития." />
          )}
          {olderEventsHref ? (
            <Link
              href={olderEventsHref}
              className="text-sm font-medium text-blue hover:underline"
            >
              По-стари събития
            </Link>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
