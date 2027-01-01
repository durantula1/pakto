import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AdminTabs } from "@/components/admin/admin-tabs";
import { AdminRequestPanel } from "@/components/feature-requests/admin-request-panel";
import { RequestStatusTag } from "@/components/feature-requests/status-tag";
import { BreadcrumbCurrent } from "@/components/workspace/app-breadcrumb";
import { PageShell } from "@/components/workspace/page/page-shell";
import { requestCode } from "@/modules/feature-requests/labels";
import { adminGetRequest } from "@/modules/feature-requests/queries";
import {
  isPlatformAdmin,
  requirePlatformAdmin,
} from "@/modules/platform-admin/access";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isPlatformAdmin())
      ? "Заявка за функция"
      : "Страницата не е намерена",
  };
}

export default async function AdminRequestPage({
  params,
  searchParams,
}: PageProps<"/app/admin/requests/[requestId]">) {
  await requirePlatformAdmin();
  const [{ requestId }, search] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(requestId).success) notFound();
  const request = await adminGetRequest(requestId);
  if (!request) notFound();

  // The list's filters travel in the address, so the way back keeps them.
  const filters = new URLSearchParams();
  for (const key of ["status", "module", "q"]) {
    const value = search[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  const back = filters.toString();

  return (
    <PageShell width="full" className="gap-5">
      <AdminTabs active="requests" />
      <BreadcrumbCurrent label={requestCode(request.number)} />
      <Link
        href={back ? `/app/admin/requests?${back}` : "/app/admin/requests"}
        className="self-start py-1 text-sm text-muted-foreground hover:text-foreground"
      >
        ← Всички заявки
      </Link>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">
            {requestCode(request.number)} · {request.organizationName}
          </span>
          <RequestStatusTag status={request.status} />
        </div>
        <h1 className="text-2xl leading-tight font-bold tracking-[-0.03em] wrap-anywhere sm:text-3xl">
          {request.title}
        </h1>
      </div>
      <AdminRequestPanel
        key={`${request.id}-${request.status}`}
        request={request}
      />
    </PageShell>
  );
}
