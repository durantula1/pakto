import Link from "next/link";
import { Sparkles } from "lucide-react";

import type { TenantContext } from "@/lib/authz/tenant-context";
import { recentReleasesForOrganization } from "@/modules/feature-requests/queries";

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
              Функцията, която заяви, е изпълнена.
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
