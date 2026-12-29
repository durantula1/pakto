import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";

import { DownloadLink } from "@/components/workspace/download-tray";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { getProject } from "@/modules/projects/queries";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { dateWithTime } from "@/lib/dates";
import { isUuid } from "@/lib/uuid";
import {
  accessLabels,
  listCaseAccess,
  membersWithoutSecondCode,
} from "@/modules/cases/access-log";

export const metadata: Metadata = { title: "Кой е отварял делото" };

const PAGE = 50;

/** For the firm's owner: who opened the case and its files, the client included. */
export default async function CaseAccessPage({
  params,
  searchParams,
}: PageProps<"/app/projects/[projectId]/access">) {
  const [{ projectId }, query, context] = await Promise.all([
    params,
    searchParams,
    requireTenantContext(),
  ]);
  if (
    !isUuid(projectId) ||
    context.role !== "owner" ||
    context.features.vertical !== "legal"
  )
    notFound();
  const project = await getProject(context.organizationId, projectId);
  if (!project) notFound();
  const page = Math.min(
    1000,
    Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1),
  );
  const [found, unprotected] = await Promise.all([
    listCaseAccess(context.organizationId, projectId, {
      limit: PAGE + 1,
      offset: (page - 1) * PAGE,
    }),
    membersWithoutSecondCode(context.organizationId),
  ]);
  const rows = found.slice(0, PAGE);
  const path = `/app/projects/${projectId}/access`;
  return (
    <PageShell>
      <PageHeader
        page="caseAccess"
        back={{ href: `/app/projects/${projectId}`, label: project.name }}
        actions={
          rows.length ? (
            <DownloadLink
              href={`/api/projects/${projectId}/access`}
              label="Кой е отварял делото · Excel"
              className="inline-flex h-10 items-center gap-2 border border-ink bg-card px-4 text-sm font-medium hover:bg-muted"
            >
              <Download className="size-4" /> Изтегли в Excel
            </DownloadLink>
          ) : null
        }
      />
      {unprotected.length ? (
        <p className="border border-l-4 border-ink border-l-warn bg-card p-4 text-sm">
          <b>Без втори код при вход:</b> {unprotected.join(", ")}. Всеки го
          включва за себе си от{" "}
          <Link
            href="/app/settings#sign-in"
            className="font-medium underline underline-offset-4"
          >
            Настройки
          </Link>
          .
        </p>
      ) : null}
      {rows.length ? (
        <ol className="border border-ink bg-card text-sm">
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid gap-x-6 gap-y-0.5 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[11rem_14rem_1fr]"
            >
              <time
                dateTime={row.at.toISOString()}
                className="font-mono text-xs leading-5 text-muted-foreground"
              >
                {dateWithTime.format(row.at)}
              </time>
              <span className="font-semibold">
                {row.who}
                {row.isClient ? (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · клиент
                  </span>
                ) : null}
              </span>
              <span className="min-w-0 break-words">
                {accessLabels[row.action]}
                {row.detail ? `: ${row.detail}` : ""}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="border bg-card p-6 text-sm text-muted-foreground">
          Още никой не е отварял делото, откакто се води тази история.
        </p>
      )}
      {page > 1 || found.length > PAGE ? (
        <nav aria-label="Страници" className="flex justify-between text-sm">
          {page > 1 ? (
            <Link
              href={`${path}?page=${page - 1}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
            >
              По-нови
            </Link>
          ) : (
            <span />
          )}
          {found.length > PAGE ? (
            <Link
              href={`${path}?page=${page + 1}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
            >
              По-стари
            </Link>
          ) : null}
        </nav>
      ) : null}
    </PageShell>
  );
}
