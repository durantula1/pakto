import { CalendarDays, FileText } from "lucide-react";

import { ClientUpload } from "@/components/portal/client-upload";
import { dateWithTime } from "@/lib/dates";
import { eventKindLabel } from "@/modules/calendar/labels";
import {
  instanceLabels,
  proceedingStateLabel,
  reservedLabel,
} from "@/modules/cases/labels";
import { formatBytes } from "@/modules/documents/config";
import type { CaseFile } from "@/modules/cases/queries";
import type { CalendarEvent } from "@/modules/calendar/queries";
import type { ProjectDocument } from "@/modules/documents/queries";
import type { DocumentRequestView } from "@/modules/document-requests/queries";

const dayFormat = new Intl.DateTimeFormat("bg-BG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Sofia",
});
const shortDay = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

/** Events the firm shared that have not passed yet (a hearing stays "next" for three hours after it starts). */
function sharedUpcoming(events: CalendarEvent[]) {
  const since = Date.now() - 3 * 3600_000;
  return events.filter(
    (event) =>
      event.clientVisible &&
      event.status === "scheduled" &&
      event.startsAt.getTime() >= since,
  );
}

/**
 * "Вашето дело" in the client portal of a law firm: the next hearing or meeting the firm shared,
 * the proceedings, the documents shared with the client, and a way to send documents back.
 */
export function CasePanel({
  projectPublicId,
  events,
  caseFile,
  documents,
  requests = [],
  canUpload,
  legal,
}: {
  projectPublicId: string;
  events: CalendarEvent[];
  caseFile: CaseFile | null;
  documents: ProjectDocument[];
  requests?: DocumentRequestView[];
  canUpload: boolean;
  legal: boolean;
}) {
  // "казус" for a matter outside court, "дело" once there is a court.
  const outside = caseFile?.outsideCourt ?? false;
  const heading = outside ? "Вашият казус" : "Вашето дело";
  const upcoming = sharedUpcoming(events);
  const next = upcoming[0];
  const shared = documents.filter((item) => item.clientVisible);
  const sent = documents.filter((item) => item.fromClient);
  return (
    <section
      aria-label={legal ? heading : "Календар и документи"}
      className="grid gap-5"
    >
      <div className="grid gap-4 border border-ink bg-card p-5">
        <span className="font-mono text-2xs tracking-[0.06em] text-blue uppercase">
          {legal ? heading : "Предстои"}
        </span>
        {next ? (
          <div className="grid gap-1">
            <span className="text-sm text-muted-foreground">
              Следващо: {eventKindLabel(next.kind, legal).toLowerCase()}
            </span>
            <b className="text-2xl leading-tight tracking-tight first-letter:uppercase">
              {dayFormat.format(next.startsAt)}
              {next.allDay
                ? ""
                : `, ${dateWithTime.format(next.startsAt).split(" ").pop()}`}
            </b>
            <span>
              {next.title}
              {next.location ? ` · ${next.location}` : ""}
            </span>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {legal
              ? outside
                ? "Няма насрочена среща. Ще Ви уведомим, когато има."
                : "Няма насрочено заседание или среща. Ще Ви уведомим, когато има."
              : "Няма насрочени срещи."}
          </p>
        )}
        {upcoming.length > 1 ? (
          <ul className="grid gap-1 border-t pt-3 text-sm">
            {upcoming.slice(1, 6).map((event) => (
              <li key={event.id} className="flex gap-2">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-blue" />
                <span>
                  {dateWithTime.format(event.startsAt)} · {event.title}
                  {event.location ? ` · ${event.location}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {requests.some((item) => item.status !== "accepted") ? (
        <div className="grid gap-3 border border-ink bg-card p-5">
          <span className="font-mono text-2xs tracking-[0.06em] text-blue uppercase">
            Нужни документи
          </span>
          <p className="text-sm text-muted-foreground">
            {requests.filter((item) => item.status === "open").length
              ? "Моля, изпратете документите по-долу. Можете да ги снимате с телефона."
              : "Получихме всичко. Адвокатът ще го прегледа."}
          </p>
          <ul className="grid border-t">
            {requests.map((item) => (
              <li key={item.id} className="grid gap-2 border-b py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <b className="font-medium">{item.title}</b>
                  <span
                    className={`border px-1.5 font-mono text-3xs uppercase ${item.status === "accepted" ? "border-ok text-ok" : item.status === "received" ? "border-border text-muted-foreground" : item.returnReason ? "border-warn text-warn" : "border-blue text-blue"}`}
                  >
                    {item.status === "accepted"
                      ? "Приет"
                      : item.status === "received"
                        ? "Изпратен, за преглед"
                        : item.returnReason
                          ? "Изпратете отново"
                          : "Очаква се"}
                  </span>
                </div>
                {item.note ? (
                  <p className="text-sm text-muted-foreground">{item.note}</p>
                ) : null}
                {item.dueOn && item.status === "open" ? (
                  <p className="text-sm">
                    До {shortDay.format(new Date(`${item.dueOn}T12:00:00Z`))}
                  </p>
                ) : null}
                {item.returnReason && item.status === "open" ? (
                  <p className="text-sm text-warn">{item.returnReason}</p>
                ) : null}
                {item.status === "open" && canUpload ? (
                  <ClientUpload
                    projectPublicId={projectPublicId}
                    requestId={item.id}
                    label="Изпратете"
                    compact
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {caseFile?.proceedings.length ? (
        <div className="grid gap-2">
          <h2 className="text-lg font-semibold">
            {outside ? "Докъде е казусът" : "Производства"}
          </h2>
          <ol className="grid border-t border-ink">
            {caseFile.proceedings.map((item, index) => (
              <li
                key={item.id}
                className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-2 border-b py-2.5 text-sm"
              >
                <span className="font-mono text-blue">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>
                  <b className="font-medium">
                    {outside && item.court
                      ? item.court
                      : instanceLabels[item.instance]}
                  </b>
                  {!outside && item.court ? ` · ${item.court}` : ""}
                  {item.caseNumber ? (
                    <span className="block text-muted-foreground">
                      {outside
                        ? `Вх. № ${item.caseNumber.replace(/^(вх\.?\s*)?№\s*/i, "")}`
                        : item.caseNumber}
                    </span>
                  ) : null}
                  {item.status === "pending" && item.reservedOn ? (
                    <span className="block text-muted-foreground">
                      {reservedLabel(item.reservedOn)}
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-3xs uppercase text-muted-foreground">
                  {proceedingStateLabel(item)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="grid gap-3">
        <h2 className="text-lg font-semibold">Документи</h2>
        {shared.length ? (
          <ul className="grid border-t border-ink">
            {shared.map((item) => (
              <li key={item.id} className="border-b py-2.5">
                <a
                  href={`/api/documents/${item.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-2 hover:text-blue"
                >
                  <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {item.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.folder ? `${item.folder} · ` : ""}
                      {shortDay.format(item.createdAt)} ·{" "}
                      {formatBytes(item.sizeBytes)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Още няма споделени документи.
          </p>
        )}
        {canUpload ? (
          <div className="grid gap-2 border-t pt-4">
            <p className="text-sm text-muted-foreground">
              Имате документ за{" "}
              {legal ? (outside ? "казуса" : "делото") : "проекта"}? Изпратете
              го оттук: договор, {outside ? "заявление" : "призовка"}, снимка на
              писмо. Отива директно при {legal ? "адвоката" : "фирмата"}.
            </p>
            <ClientUpload projectPublicId={projectPublicId} />
            {sent.length ? (
              <p className="text-xs text-muted-foreground">
                Изпратени от Вас: {sent.map((item) => item.name).join(", ")}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
