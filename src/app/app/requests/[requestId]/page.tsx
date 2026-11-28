import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { RequestStatusTag } from "@/components/feature-requests/status-tag";
import { RequestTimeline } from "@/components/feature-requests/request-timeline";
import { BreadcrumbCurrent } from "@/components/workspace/app-breadcrumb";
import { PageShell } from "@/components/workspace/page/page-shell";
import { dateOnly, dateWithTime } from "@/lib/dates";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { moduleLabels, requestCode } from "@/modules/feature-requests/labels";
import { markRequestSeen } from "@/modules/feature-requests/mutations";
import { getOrganizationRequest } from "@/modules/feature-requests/queries";

export const metadata: Metadata = { title: "Заявка за функция" };

export default async function RequestPage({
  params,
  searchParams,
}: PageProps<"/app/requests/[requestId]">) {
  const { requestId } = await params;
  if (!z.uuid().safeParse(requestId).success) notFound();
  const context = await requireTenantContext();
  const request = await getOrganizationRequest(context, requestId);
  if (!request) notFound();
  if (request.news) await markRequestSeen(context, request.id);
  const sent = (await searchParams).sent === "1";

  return (
    <PageShell width="full" className="gap-6">
      <BreadcrumbCurrent label={requestCode(request.number)} />
      <Link
        href="/app/requests"
        className="self-start text-sm text-muted-foreground hover:text-foreground"
      >
        ← Всички заявки
      </Link>
      {sent ? (
        <p
          role="status"
          className="border border-ok bg-ok-tint px-4 py-3 text-sm"
        >
          <b>Заявката е изпратена.</b> Ще ти отговорим до 3 работни дни. Всички
          в екипа я виждат тук.
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">
            {requestCode(request.number)}
          </span>
          <RequestStatusTag status={request.status} />
          <span className="border border-ink px-1.5 py-0.5 font-mono text-2xs tracking-[0.06em] uppercase">
            {moduleLabels[request.module]}
          </span>
        </div>
        <h1 className="text-3xl leading-[0.95] font-black tracking-[-0.05em] sm:text-4xl">
          {request.title}
        </h1>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {request.status === "released" && request.releaseWhere ? (
            <div className="border border-ok bg-ok-tint px-4 py-3.5">
              <span className="font-mono text-2xs tracking-[0.06em] text-ok uppercase">
                Изпълнена
              </span>
              <p className="mt-1">Къде е: {request.releaseWhere}</p>
            </div>
          ) : null}
          {request.reply ? (
            <div className="border border-l-4 border-ink border-l-blue bg-card px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-2xs tracking-[0.06em] text-blue uppercase">
                  Отговор от Pakto
                </span>
                {request.repliedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {dateWithTime.format(new Date(request.repliedAt))}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 whitespace-pre-line">{request.reply}</p>
            </div>
          ) : request.status === "received" ? (
            <p className="border border-dashed border-ink px-4 py-3.5 text-sm text-muted-foreground">
              Получихме заявката. Отговаряме до 3 работни дни.
            </p>
          ) : null}
          <div className="border border-ink px-4 py-3.5">
            <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
              Заявката
            </span>
            <p className="mt-2 whitespace-pre-line">{request.body}</p>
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
                  className="max-h-72 border border-hairline"
                />
              </a>
            ) : null}
            <p className="mt-3 text-sm text-muted-foreground">
              {request.authorName} ·{" "}
              {dateOnly.format(new Date(request.createdAt))}
            </p>
          </div>
        </div>
        <RequestTimeline
          status={request.status}
          events={request.events}
          dueOn={request.dueOn}
        />
      </div>
    </PageShell>
  );
}
