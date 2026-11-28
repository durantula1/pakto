import Link from "next/link";
import { Lightbulb, Sparkles } from "lucide-react";

import type { TenantContext } from "@/lib/authz/tenant-context";
import { recentReleasesForOrganization } from "@/modules/feature-requests/queries";
import { NewRequestDialog } from "./new-request-dialog";

/** "Готово е": a feature the company asked for went live this week. */
export async function ReleasedRequestCards({
  context,
}: {
  context: TenantContext;
}) {
  const releases = await recentReleasesForOrganization(context);
  if (!releases.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {releases.map((release) => (
        <div
          key={release.id}
          className="flex flex-col gap-3 border border-ok bg-ok-tint px-4 py-3.5 sm:flex-row sm:items-center"
        >
          <Sparkles
            className="size-5 shrink-0 text-ok max-sm:hidden"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Готово е: „{release.title}“</p>
            <p className="text-sm text-muted-foreground">
              Функцията, която фирмата ти заяви, е изпълнена.
              {release.where ? ` Къде е: ${release.where}` : ""}
            </p>
          </div>
          <Link
            href={`/app/requests/${release.id}`}
            className="self-start border border-ink px-3 py-1.5 text-sm font-medium whitespace-nowrap hover:bg-ink hover:text-paper sm:self-center"
          >
            Виж заявката
          </Link>
        </div>
      ))}
    </div>
  );
}

/** On phones the sidebar box is not there, so the dashboard carries the invitation. */
export function AskForFeatureCard() {
  return (
    <div className="flex gap-3 border border-blue bg-blue-tint p-4 lg:hidden">
      <Lightbulb className="mt-0.5 size-5 shrink-0 text-blue" aria-hidden />
      <div>
        <p className="font-bold">Липсва ти нещо в Pakto?</p>
        <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
          Одобрените идеи пускаме до месец.
        </p>
        <NewRequestDialog />
      </div>
    </div>
  );
}
