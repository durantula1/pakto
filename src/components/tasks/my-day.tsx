"use client";

import { useState } from "react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TaskCheck } from "@/components/tasks/task-check";
import { cn } from "@/lib/utils";
import {
  formatDue,
  isForToday,
  isOverdue,
  taskStatusLabels,
  type TaskItem,
} from "@/modules/tasks/labels";

/**
 * Tasks on a phone: one list by urgency instead of a board. A tap on the box finishes a task, a tap
 * on the text opens it. "Мои / Всички" and the project are the only choices.
 */
export function MyDay({
  tasks,
  projects,
  today,
  currentUserId,
  who,
  onWho,
  project,
  onProject,
  seesEveryone,
  fixedProject,
  onOpen,
}: {
  tasks: TaskItem[];
  projects: { id: string; name: string }[];
  today: string;
  currentUserId: string;
  /** "mine" or "all" */
  who: "mine" | "all";
  onWho: (who: "mine" | "all") => void;
  project: string;
  onProject: (id: string) => void;
  seesEveryone: boolean;
  fixedProject: boolean;
  onOpen: (task: TaskItem) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const inProject = tasks.filter(
    (task) => project === "all" || task.projectId === project,
  );
  const mine = inProject.filter((task) => task.assigneeId === currentUserId);
  const shown = who === "mine" ? mine : inProject;
  const open = shown.filter((task) => task.status !== "done");
  const done = shown.filter((task) => task.status === "done");
  const late = open.filter((task) => isOverdue(task, today));
  const now = open.filter(
    (task) => !isOverdue(task, today) && isForToday(task, today),
  );
  const ahead = open.filter(
    (task) => !isOverdue(task, today) && !isForToday(task, today),
  );
  const openCount = (list: TaskItem[]) =>
    list.filter((task) => task.status !== "done").length;
  const pickProject = !fixedProject && projects.length > 1;
  const row = {
    today,
    onOpen,
    showProject: !fixedProject,
    showPerson: who === "all" && seesEveryone,
  };

  return (
    <div className="flex flex-col gap-5">
      {seesEveryone || pickProject ? (
        <div className="flex items-stretch border border-ink bg-card">
          {seesEveryone
            ? (
                [
                  ["mine", "Мои", openCount(mine)],
                  ["all", "Всички", openCount(inProject)],
                ] as const
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={who === value}
                  onClick={() => onWho(value)}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 border-r border-ink px-2 text-sm font-semibold last:border-r-0 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:bg-ink aria-pressed:text-paper"
                >
                  {label}
                  <span className="font-mono text-xs font-normal opacity-70">
                    {count}
                  </span>
                </button>
              ))
            : null}
          {pickProject ? (
            <Select
              aria-label="Проект"
              className="min-w-0 flex-[1.3]"
              selectedKey={project}
              onSelectionChange={(key) => onProject(String(key))}
            >
              <SelectTrigger className="h-full min-h-11 w-full min-w-0 border-0 bg-transparent font-semibold">
                <SelectValue className="block truncate">
                  {() =>
                    project === "all"
                      ? "Проект"
                      : projects.find((item) => item.id === project)?.name
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem id="all">Всички проекти</SelectItem>
                  {projects.map((item) => (
                    <SelectItem key={item.id} id={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          ) : null}
        </div>
      ) : null}

      {open.length ? null : (
        <p className="border bg-card px-4 py-6 text-sm text-muted-foreground">
          {who === "mine" && openCount(inProject)
            ? "Нямаш свои задачи. Виж „Всички“ за задачите на екипа."
            : tasks.length
              ? "Няма отворени задачи."
              : "Още няма задачи. Добави първата с „Нова задача“: какво, кой я прави и до кога. Клиентът не ги вижда."}
        </p>
      )}
      <Group title="Просрочени" tone="late" tasks={late} {...row} />
      <Group title="Днес" tasks={now} {...row} />
      <Group title="Напред" tasks={ahead} {...row} />
      {done.length ? (
        showDone ? (
          <Group title="Готови" tasks={done} {...row} />
        ) : (
          <button
            type="button"
            onClick={() => setShowDone(true)}
            className="min-h-11 self-start text-sm font-medium text-blue underline-offset-4 hover:underline"
          >
            Покажи готовите ({done.length})
          </button>
        )
      ) : null}
    </div>
  );
}

function Group({
  title,
  tone,
  tasks,
  today,
  onOpen,
  showProject,
  showPerson,
}: {
  title: string;
  tone?: "late";
  tasks: TaskItem[];
  today: string;
  onOpen: (task: TaskItem) => void;
  showProject: boolean;
  showPerson: boolean;
}) {
  if (!tasks.length) return null;
  return (
    <section>
      <h2
        className={cn(
          "flex items-baseline justify-between border-b border-ink pb-1.5 text-base font-bold",
          tone === "late" && "text-late",
        )}
      >
        {title}
        <span className="font-mono text-sm font-normal text-muted-foreground">
          {tasks.length}
        </span>
      </h2>
      <ul>
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            today={today}
            onOpen={onOpen}
            showProject={showProject}
            showPerson={showPerson}
          />
        ))}
      </ul>
    </section>
  );
}

function TaskRow({
  task,
  today,
  onOpen,
  showProject,
  showPerson,
}: {
  task: TaskItem;
  today: string;
  onOpen: (task: TaskItem) => void;
  showProject: boolean;
  showPerson: boolean;
}) {
  const done = task.status === "done";
  const details = [
    showProject ? task.projectName : null,
    showPerson ? (task.assigneeName ?? "без отговорник") : null,
    task.status === "doing" || task.status === "review"
      ? taskStatusLabels[task.status].toLowerCase()
      : null,
  ].filter(Boolean);
  return (
    <li className="flex items-stretch border-b">
      <TaskCheck task={task} className="-ml-3" />
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block leading-snug font-medium",
              done && "text-muted-foreground line-through",
            )}
          >
            {task.title}
          </span>
          {details.length ? (
            <span className="block truncate text-sm text-muted-foreground">
              {details.join(" · ")}
            </span>
          ) : null}
        </span>
        {task.dueOn && !done ? (
          <span
            className={cn(
              "shrink-0 text-sm tabular-nums",
              isOverdue(task, today)
                ? "font-semibold text-late"
                : "text-muted-foreground",
            )}
          >
            {formatDue(task.dueOn, today)}
          </span>
        ) : null}
      </button>
    </li>
  );
}
