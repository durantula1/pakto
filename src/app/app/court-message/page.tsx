import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CourtMessage } from "@/components/cases/court-message";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { eventFormOptions } from "@/modules/calendar/view";

export const metadata: Metadata = { title: "Съобщение от съда" };

/** From the day an electronic court message was sent (or opened) to the last day to act, чл. 41а ГПК. */
export default async function CourtMessagePage({
  searchParams,
}: PageProps<"/app/court-message">) {
  const context = await requireTenantContext();
  if (context.features.vertical !== "legal" || !context.features.calendar)
    notFound();
  const [{ projectId }, options] = await Promise.all([
    searchParams,
    eventFormOptions(context),
  ]);
  return (
    <PageShell>
      <PageHeader page="courtMessage" back={{ href: "/app", label: "Днес" }} />
      <CourtMessage
        projects={options.projects}
        proceedings={options.proceedings}
        initialProject={
          options.projects.some((item) => item.id === projectId)
            ? String(projectId)
            : ""
        }
        today={sofiaTodayIso()}
      />
    </PageShell>
  );
}
