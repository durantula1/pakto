import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { TaskBoard } from "@/components/tasks/task-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  canAssignTasks,
  listAssignablePeople,
  listTaskProjects,
  listTaskStages,
  listTasks,
  today,
} from "@/modules/tasks/queries";

export const metadata: Metadata = { title: "Задачи" };

export default async function TasksPage({
  searchParams,
}: PageProps<"/app/tasks">) {
  const [context, params] = await Promise.all([
    requireTenantContext(),
    searchParams,
  ]);
  if (!context.features.tasks) notFound();
  const seesEveryone = can(context, "tasks.view_all");
  const canAssign = canAssignTasks(context);
  // The day of the whole team, so only who sees everyone's tasks gets it.
  const showToday = seesEveryone && params.view === "today";
  const [tasks, projects, people, stages] = await Promise.all([
    listTasks(context),
    listTaskProjects(context),
    // Whoever cannot assign or see others only ever needs their own name.
    listAssignablePeople(context),
    listTaskStages(context),
  ]);
  return (
    <PageShell>
      <PageHeader
        page="tasks"
        actions={projects.length ? <NewTaskButton /> : null}
      />
      <TaskBoard
        stages={stages}
        tasks={tasks}
        people={
          seesEveryone || canAssign
            ? people
            : people.filter((person) => person.userId === context.userId)
        }
        projects={projects}
        today={today()}
        currentUserId={context.userId}
        canAssign={canAssign}
        seesEveryone={seesEveryone}
        initialView={showToday ? "today" : "board"}
      />
    </PageShell>
  );
}
