import { Skeleton } from "@/components/ui/skeleton";
import { TabsSkeleton } from "@/components/ui/tabs";
import { ProjectDashboardSkeleton } from "@/components/projects/project-dashboard";
import { DetailHeaderSkeleton } from "@/components/workspace/detail-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import {
  StatCardSkeleton,
  type StatTone,
} from "@/components/workspace/stat-card";

export const projectStatLabels = {
  price: "Крайна цена",
  paid: "Получено",
  remaining: "Остава",
  deadline: "Краен срок",
};

/** "Остава" and "Краен срок" turn coral when overdue, which is unknown while loading. */
const projectStatTones: Record<keyof typeof projectStatLabels, StatTone> = {
  price: "mint",
  paid: "teal",
  remaining: "sand",
  deadline: "blue",
};

const projectStatusLabels: Record<string, string> = {
  active: "Активен",
  completed: "Приключен",
  archived: "В архива",
};
const caseStatusLabels: Record<string, string> = {
  active: "Активно",
  completed: "Приключено",
  archived: "В архива",
};
/** "Активен" for a project, "Активно" for a law firm's case. */
export const projectStatusLabel = (status: string, legal: boolean) =>
  (legal ? caseStatusLabels : projectStatusLabels)[status] ?? status;
// Pastel brand tones for the status badge in project lists.
export const projectStatusBadgeVariants = {
  active: "ok-tint",
  completed: "blue-tint",
  archived: "stone-soft",
} as const;

export const projectTabLabels = {
  overview: "Преглед",
  documents: "Оферти",
  work: "Работа",
  choices: "Въпроси",
  tasks: "Задачи",
  payments: "Плащания",
  notes: "Бележки",
};

export const projectStatsClassName = "grid grid-cols-2 gap-3 xl:grid-cols-4";

/** A law firm's case: no price, stages or offers, only its own tabs. */
export const caseTabLabels = ["Досие", "Файлове", "Хонорари", "Бележки"];

export function CasePageSkeleton() {
  return (
    <PageShell loading>
      <DetailHeaderSkeleton backLabel="Дела" inBreadcrumb />
      <div className="flex flex-col gap-2">
        <TabsSkeleton labels={caseTabLabels} />
        <div className="flex flex-col gap-4 pt-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    </PageShell>
  );
}

/** Mirrors the project page opened on its default "overview" tab. */
export function ProjectPageSkeleton() {
  return (
    <PageShell loading>
      <DetailHeaderSkeleton backLabel="Проекти" inBreadcrumb />
      <div className={projectStatsClassName}>
        {(
          Object.keys(projectStatLabels) as Array<
            keyof typeof projectStatLabels
          >
        ).map((key) => (
          <StatCardSkeleton
            key={key}
            label={projectStatLabels[key]}
            tone={projectStatTones[key]}
            hint
          />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <TabsSkeleton labels={Object.values(projectTabLabels)} />
        <div className="pt-4">
          <ProjectDashboardSkeleton />
        </div>
      </div>
    </PageShell>
  );
}
