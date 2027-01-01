"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";

import { FacetFilter, monthStart } from "@/app/app/finance/finance-toolbar";
import { ClientCombobox } from "@/components/clients/client-combobox";
import { Button } from "@/components/ui/button";
import {
  PeriodFilter,
  type Period,
} from "@/components/workspace/period-filter";
import {
  ProjectCombobox,
  type ProjectOption,
} from "@/components/workspace/project-combobox";
import { pageHref } from "@/lib/pagination";
import { feeStatusOptions } from "@/modules/cases/fees";
import type { ClientOption } from "@/modules/clients/queries";

const dayBefore = (iso: string) =>
  new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);

/** Whole months and years, unlike „Плащания“: a due date can be ahead of today. */
function presets(today: string) {
  const year = Number(today.slice(0, 4));
  const month = (offset: number) => ({
    from: monthStart(today, offset),
    to: dayBefore(monthStart(today, offset + 1)),
  });
  return [
    { label: "Миналия месец", ...month(-1) },
    { label: "Този месец", ...month(0) },
    { label: "Следващия месец", ...month(1) },
    { label: "Тази година", from: `${year}-01-01`, to: `${year}-12-31` },
    {
      label: "Миналата година",
      from: `${year - 1}-01-01`,
      to: `${year - 1}-12-31`,
    },
  ];
}

/** Filters of a law firm's fees, applied as soon as they change. */
export function FeesToolbar({
  today,
  period,
  status,
  project,
  client,
}: {
  today: string;
  period: Period | null;
  status: string;
  project: ProjectOption | null;
  client: ClientOption | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const current = {
    from: period?.from,
    to: period?.to,
    status: status === "all" ? undefined : status,
    projectId: project?.id,
    clientId: client?.id,
  };
  const go = (params: Record<string, string | undefined>) =>
    startTransition(() =>
      router.replace(pageHref(pathname, params, "page", 1), { scroll: false }),
    );
  const apply = (next: Record<string, string | undefined>) =>
    go({ ...current, ...next });

  return (
    <div
      className="flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2"
      aria-busy={pending || undefined}
    >
      <div className="sm:w-52">
        <ClientCombobox
          key={client?.id ?? "all"}
          allLabel="Всички клиенти"
          defaultValue={client}
          inputClassName="h-8 pl-2.5 pr-8 text-sm max-sm:h-11"
          onChange={(next) => apply({ clientId: next?.id })}
        />
      </div>
      <div className="sm:w-52">
        <ProjectCombobox
          key={project?.id ?? "all"}
          allLabel="Всички дела"
          aria-label="Дело"
          defaultValue={project}
          inputClassName="max-sm:h-11"
          onChange={(next) => apply({ projectId: next?.id })}
        />
      </div>
      <div className="max-sm:*:w-full">
        <FacetFilter
          label="Статус"
          value={status}
          options={feeStatusOptions}
          className="min-w-24 max-sm:h-11 max-sm:w-full max-sm:justify-start"
          onChange={(next) =>
            apply({ status: next === "all" ? undefined : next })
          }
        />
      </div>
      <PeriodFilter
        value={period}
        presets={presets(today)}
        allLabel="Всички дати"
        className="sm:min-w-36 max-sm:h-11 max-sm:w-full max-sm:px-2"
        onChange={(next) => apply({ from: next?.from, to: next?.to })}
      />
      {Object.values(current).some(Boolean) ? (
        <Button variant="ghost" onPress={() => go({})}>
          Изчисти <X data-icon="inline-end" />
        </Button>
      ) : null}
      {pending ? (
        <Loader2
          className="size-4 animate-spin text-muted-foreground"
          aria-label="Зареждане"
        />
      ) : null}
    </div>
  );
}
