"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { flushSync } from "react-dom";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArrowRight, CalendarDays, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { TaskSheet, type TaskSheetTarget } from "@/components/tasks/task-sheet";
import { offerStageDone } from "@/components/tasks/stage-ready";
import { MyDay } from "@/components/tasks/my-day";
import { TodayView } from "@/components/tasks/today-view";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { setTaskStatusAction } from "@/modules/tasks/actions";
import {
  formatDue,
  initials,
  isOverdue,
  projectTone,
  taskStatusDots,
  taskStatusLabels,
  taskStatuses,
  type TaskItem,
  type TaskPerson,
  type TaskStage,
  type TaskStatus,
} from "@/modules/tasks/labels";

const UNASSIGNED = "none";

export type TaskView = "board" | "list" | "today";
const viewOptions: { id: TaskView; label: string }[] = [
  { id: "board", label: "Табло" },
  { id: "list", label: "Списък" },
  { id: "today", label: "Кой какво прави днес" },
];

/**
 * The tasks board and its list, one component for the company page and a project's tab. Filtering by
 * person and project happens here on the loaded tasks, so a click answers at once. Phones get one
 * list by urgency (`MyDay`) in its place.
 */
export function TaskBoard({
  tasks,
  people,
  projects,
  stages = [],
  today,
  currentUserId,
  canAssign,
  seesEveryone,
  fixedProject,
  canCreate = true,
  initialView = "board",
}: {
  tasks: TaskItem[];
  /** Open stages a task can be part of. */
  stages?: TaskStage[];
  people: TaskPerson[];
  projects: { id: string; name: string }[];
  today: string;
  currentUserId: string;
  canAssign: boolean;
  /** Holds "tasks.view_all": the team strip and the people list make sense. */
  seesEveryone: boolean;
  /** Set on a project's own tab: no project filter, no project tag on cards. */
  fixedProject?: { id: string; name: string };
  /** False on a finished or archived project. */
  canCreate?: boolean;
  initialView?: TaskView;
}) {
  const [view, setView] = useState<TaskView>(initialView);
  // Not chosen yet: the board starts with everyone, the phone's list with your own tasks.
  const [chosenWho, setWho] = useState<string | null>(null);
  const who = chosenWho ?? "all";
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [target, setTarget] = useState<TaskSheetTarget | null>(null);

  // A dropped card shows its new column at once; the real status arrives with the refreshed page.
  const [moved, setMoved] = useState<Record<string, TaskStatus>>({});
  const [dragging, setDragging] = useState<TaskItem | null>(null);
  const [, startMoving] = useTransition();
  const justDragged = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press picks a card up on a phone; a swipe still scrolls the page.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
  );
  const current = useMemo(
    () =>
      tasks.map((task) =>
        moved[task.id] ? { ...task, status: moved[task.id]! } : task,
      ),
    [tasks, moved],
  );

  function onDragStart(event: DragStartEvent) {
    setDragging(current.find((task) => task.id === event.active.id) ?? null);
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null);
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 250);
    const task = current.find((item) => item.id === event.active.id);
    const status = event.over?.id as TaskStatus | undefined;
    if (
      !task ||
      !status ||
      status === task.status ||
      !taskStatuses.includes(status)
    )
      return;
    const apply = () =>
      flushSync(() => setMoved((state) => ({ ...state, [task.id]: status })));
    // Cards glide to their new place where the browser can animate it; elsewhere they simply appear there.
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!reduce && "startViewTransition" in document)
      (
        document as Document & {
          startViewTransition: (run: () => void) => unknown;
        }
      ).startViewTransition(apply);
    else apply();
    const formData = new FormData();
    formData.set("taskId", task.id);
    formData.set("status", status);
    startMoving(async () => {
      const result = await setTaskStatusAction(formData);
      if (result.error) toast.error(result.error);
      else offerStageDone(result.stageReady);
      setMoved((state) => {
        const next = { ...state };
        delete next[task.id];
        return next;
      });
    });
  }

  const shown = useMemo(
    () =>
      current.filter(
        (task) =>
          (who === "all" ||
            (who === UNASSIGNED
              ? task.assigneeId === null
              : task.assigneeId === who)) &&
          (projectFilter === "all" || task.projectId === projectFilter),
      ),
    [current, who, projectFilter],
  );

  const open = current.filter((task) => task.status !== "done");
  const counts = new Map<string, { open: number; late: number }>();
  for (const task of open) {
    const key = task.assigneeId ?? UNASSIGNED;
    const entry = counts.get(key) ?? { open: 0, late: 0 };
    entry.open += 1;
    if (isOverdue(task, today)) entry.late += 1;
    counts.set(key, entry);
  }
  const projectsWithTasks = projects.filter((project) =>
    current.some((task) => task.projectId === project.id),
  );
  // A task that was deleted or moved away from the caller closes its panel.
  const editing =
    target?.mode === "edit"
      ? tasks.find((task) => task.id === target.task.id)
      : null;
  // "Ново → Задача" and the page's own button open the panel through `?new=1`.
  const wantsNew = useSearchParams().get("new") === "1" && canCreate;
  const hasMine = open.some((task) => task.assigneeId === currentUserId);
  const phoneWho =
    chosenWho === null
      ? hasMine || !open.length
        ? "mine"
        : "all"
      : chosenWho === currentUserId
        ? "mine"
        : "all";
  function newTask(): TaskSheetTarget {
    const phone = window.matchMedia("(max-width: 47.99rem)").matches;
    const person = phone ? (phoneWho === "mine" ? currentUserId : "all") : who;
    return {
      mode: "create",
      projectId:
        fixedProject?.id ??
        (projectFilter === "all" ? undefined : projectFilter),
      assigneeId:
        person !== "all" && person !== UNASSIGNED && canAssign
          ? person
          : undefined,
    };
  }
  const sheetTarget: TaskSheetTarget | null =
    target?.mode === "edit"
      ? editing
        ? { mode: "edit", task: editing }
        : null
      : (target ??
        (wantsNew && typeof window !== "undefined" ? newTask() : null));
  function closeSheet() {
    setTarget(null);
    if (!wantsNew) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("new");
    window.history.replaceState(null, "", url);
  }
  const peopleOptions = [
    { id: "all", label: "Всички хора" },
    ...people.map((person) => ({
      id: person.userId,
      label: `${person.userId === currentUserId ? `${person.name} (аз)` : person.name}${countLabel(counts.get(person.userId))}`,
    })),
    ...(counts.has(UNASSIGNED) || who === UNASSIGNED
      ? [
          {
            id: UNASSIGNED,
            label: `Без отговорник${countLabel(counts.get(UNASSIGNED))}`,
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {fixedProject && canCreate ? (
        <Button
          type="button"
          className="min-h-10 gap-2 self-start px-4 font-semibold md:hidden"
          onPress={() => setTarget(newTask())}
        >
          <Plus className="size-4" /> Нова задача
        </Button>
      ) : null}
      <div className="md:hidden">
        <MyDay
          tasks={current}
          projects={projectsWithTasks}
          today={today}
          currentUserId={currentUserId}
          who={seesEveryone ? phoneWho : "all"}
          onWho={(value) => setWho(value === "mine" ? currentUserId : "all")}
          project={projectFilter}
          onProject={setProjectFilter}
          seesEveryone={seesEveryone}
          fixedProject={Boolean(fixedProject)}
          onOpen={(task) => setTarget({ mode: "edit", task })}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-4 max-md:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {seesEveryone && view !== "today" ? (
            <BarSelect
              label="Човек"
              value={who}
              onChange={setWho}
              options={peopleOptions}
            />
          ) : null}
          {!fixedProject && projectsWithTasks.length > 1 ? (
            <BarSelect
              label="Проект"
              value={projectFilter}
              onChange={setProjectFilter}
              options={[
                { id: "all", label: "Всички проекти" },
                ...projectsWithTasks.map((project) => ({
                  id: project.id,
                  label: project.name,
                })),
              ]}
            />
          ) : null}
          <BarSelect
            label="Изглед"
            value={view}
            onChange={(value) => setView(value as TaskView)}
            options={viewOptions.filter(
              (option) =>
                option.id !== "today" || (seesEveryone && !fixedProject),
            )}
          />
          {fixedProject && canCreate ? (
            <Button
              type="button"
              className="ml-auto min-h-10 gap-2 px-4 font-semibold"
              onPress={() => setTarget(newTask())}
            >
              <Plus className="size-4" /> Нова задача
            </Button>
          ) : null}
        </div>

        {!tasks.length ? (
          <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
            Още няма задачи. Добави първата с „Нова задача“: какво, за кой
            проект, кой я прави и до кога. Клиентът не ги вижда.
          </p>
        ) : view === "today" ? (
          <TodayView
            tasks={
              projectFilter === "all"
                ? current
                : current.filter((task) => task.projectId === projectFilter)
            }
            people={people}
            today={today}
            onOpen={(task) => setTarget({ mode: "edit", task })}
          />
        ) : view === "board" ? (
          <DndContext
            id="task-board"
            sensors={sensors}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setDragging(null)}
          >
            <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
              {taskStatuses.map((status) => (
                <Column
                  key={status}
                  status={status}
                  tasks={shown.filter((task) => task.status === status)}
                  today={today}
                  fixedProject={fixedProject}
                  onOpen={(task) => {
                    if (!justDragged.current) setTarget({ mode: "edit", task });
                  }}
                />
              ))}
            </div>
            <DragOverlay
              dropAnimation={{
                duration: 220,
                easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
              }}
            >
              {dragging ? (
                <CardView
                  task={dragging}
                  today={today}
                  fixedProject={fixedProject}
                  overlay
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <ListView
            tasks={shown}
            today={today}
            fixedProject={fixedProject}
            people={people}
            onOpen={(task) => setTarget({ mode: "edit", task })}
            groupByPerson={seesEveryone}
          />
        )}
      </div>

      <TaskSheet
        target={sheetTarget}
        onClose={closeSheet}
        projects={fixedProject ? [fixedProject] : projects}
        people={people}
        stages={stages}
        canAssign={canAssign}
        currentUserId={currentUserId}
      />
    </div>
  );
}

function countLabel(counts?: { open: number; late: number }) {
  if (!counts) return "";
  return ` · ${counts.open}${counts.late ? `, ${counts.late} ${counts.late === 1 ? "просрочена" : "просрочени"}` : ""}`;
}

/** One choice of the filter row: the row reads as a sentence, "Всички хора, Всички проекти, Табло". */
function BarSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <Select
      aria-label={label}
      selectedKey={value}
      onSelectionChange={(key) => onChange(String(key))}
    >
      <SelectTrigger className="h-10 max-w-72 min-w-40 bg-card font-medium">
        <SelectValue className="block truncate" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.id} id={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

/** Done cards a column shows before "Покажи всички". */
const DONE_LIMIT = 6;

function Column({
  status,
  tasks,
  today,
  fixedProject,
  onOpen,
}: {
  status: TaskStatus;
  tasks: TaskItem[];
  today: string;
  fixedProject?: { id: string; name: string };
  onOpen: (task: TaskItem) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  // "Готово" only grows: it shows a few cards and the rest on request, so the open work stays in view.
  const [expanded, setExpanded] = useState(false);
  const limit = status === "done" && !expanded ? DONE_LIMIT : Infinity;
  const shown = tasks.slice(0, limit);
  return (
    <section
      ref={setNodeRef}
      aria-label={taskStatusLabels[status]}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-2xl border border-ink/10 bg-ink/[0.06] p-2.5 transition-[background-color,box-shadow] duration-200 motion-reduce:transition-none",
        isOver && "bg-ink/10 shadow-[inset_0_0_0_2px_var(--color-primary)]",
      )}
    >
      <h2 className="flex items-center gap-2 px-1 py-0.5 text-sm font-semibold">
        <span className={cn("size-2.5", taskStatusDots[status])} aria-hidden />
        {taskStatusLabels[status]}
        <span className="font-normal text-muted-foreground">
          {tasks.length}
        </span>
      </h2>
      {tasks.length ? (
        shown.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            today={today}
            fixedProject={fixedProject}
            onOpen={onOpen}
          />
        ))
      ) : (
        <p className="rounded-xl border border-dashed border-ink/30 px-3 py-6 text-center text-sm font-medium text-ink/70">
          Няма задачи
        </p>
      )}
      {tasks.length > shown.length ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="px-1 py-1 text-left text-sm font-medium text-blue underline underline-offset-2"
        >
          Покажи всички ({tasks.length})
        </button>
      ) : null}
    </section>
  );
}

function TaskCard({
  task,
  today,
  fixedProject,
  onOpen,
}: {
  task: TaskItem;
  today: string;
  fixedProject?: { id: string; name: string };
  onOpen: (task: TaskItem) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: !task.canEdit,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      tabIndex={-1}
      role="presentation"
      style={{
        viewTransitionName: `task-${task.id}`,
        touchAction: task.canEdit ? "manipulation" : undefined,
      }}
      className={cn(
        "animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none",
        task.canEdit && "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-30",
      )}
    >
      <CardView
        task={task}
        today={today}
        fixedProject={fixedProject}
        onOpen={onOpen}
      />
    </div>
  );
}

/** The card itself, also what follows the pointer while dragging. */
function CardView({
  task,
  today,
  fixedProject,
  onOpen,
  overlay = false,
}: {
  task: TaskItem;
  today: string;
  fixedProject?: { id: string; name: string };
  onOpen?: (task: TaskItem) => void;
  overlay?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const late = isOverdue(task, today);
  const next = taskStatuses[taskStatuses.indexOf(task.status) + 1];

  function advance() {
    if (!next) return;
    const formData = new FormData();
    formData.set("taskId", task.id);
    formData.set("status", next);
    startTransition(async () => {
      const result = await setTaskStatusAction(formData);
      if (result.error) toast.error(result.error);
      else offerStageDone(result.stageReady);
    });
  }

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-2 rounded-xl border bg-card p-3 transition-[opacity,box-shadow,transform] duration-200 motion-reduce:transition-none",
        !overlay && "",
        late && "border-destructive/40",
        pending && "opacity-60",
        overlay &&
          "rotate-2 scale-[1.03] cursor-grabbing shadow-[6px_6px_0_var(--ink)]",
      )}
    >
      {fixedProject ? null : (
        <span
          className={cn(
            "self-start rounded-md px-2 py-0.5 text-xs font-semibold",
            projectTone(task.projectId),
          )}
        >
          {task.projectName}
        </span>
      )}
      <button
        type="button"
        onClick={() => onOpen?.(task)}
        className="text-left font-medium leading-snug after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {task.title}
      </button>
      {task.milestoneTitle ? (
        <span className="text-xs text-muted-foreground">
          Етап: {task.milestoneTitle}
        </span>
      ) : null}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {task.dueOn ? (
          <span
            className={cn(
              "inline-flex items-center gap-1",
              late && "font-semibold text-destructive",
            )}
          >
            <CalendarDays className="size-3.5" />
            {formatDue(task.dueOn, today)}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5">
          {task.canEdit && next && !overlay ? (
            <button
              type="button"
              onClick={advance}
              onPointerDown={(event) => event.stopPropagation()}
              disabled={pending}
              aria-label={`Премести към „${taskStatusLabels[next]}“`}
              title={`Към „${taskStatusLabels[next]}“`}
              className="relative z-10 grid size-6 place-items-center border bg-background text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
            >
              <ArrowRight className="size-3.5" />
            </button>
          ) : null}
          {task.assigneeName ? (
            <span
              className="grid size-6 place-items-center bg-ink text-3xs font-bold text-paper"
              title={task.assigneeName}
            >
              {initials(task.assigneeName)}
            </span>
          ) : (
            <span className="rounded-md bg-muted px-1.5 py-0.5">
              без отговорник
            </span>
          )}
        </span>
      </div>
    </article>
  );
}

function ListView({
  tasks,
  today,
  fixedProject,
  people,
  onOpen,
  groupByPerson,
}: {
  tasks: TaskItem[];
  today: string;
  fixedProject?: { id: string; name: string };
  people: TaskPerson[];
  onOpen: (task: TaskItem) => void;
  groupByPerson: boolean;
}) {
  const groups = groupByPerson
    ? [
        ...people.map((person) => ({
          key: person.userId,
          name: person.name,
          items: tasks.filter((task) => task.assigneeId === person.userId),
        })),
        {
          key: UNASSIGNED,
          name: "Без отговорник",
          items: tasks.filter((task) => task.assigneeId === null),
        },
      ].filter((group) => group.items.length)
    : [{ key: "all", name: "", items: tasks }];
  if (!tasks.length)
    return (
      <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
        Няма задачи за този избор.
      </p>
    );
  return (
    <div className="divide-y rounded-2xl border bg-card">
      {groups.map((group) => (
        <ListGroup
          key={group.key}
          name={group.name}
          tasks={group.items}
          today={today}
          fixedProject={fixedProject}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}

function ListGroup({
  name,
  tasks,
  today,
  fixedProject,
  onOpen,
}: {
  name: string;
  tasks: TaskItem[];
  today: string;
  fixedProject?: { id: string; name: string };
  onOpen: (task: TaskItem) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const openCount = tasks.filter((task) => task.status !== "done").length;
  const late = tasks.filter((task) => isOverdue(task, today)).length;
  return (
    <div>
      {name ? (
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span className="grid size-7 place-items-center bg-ink text-3xs font-bold text-paper">
            {name === "Без отговорник" ? "○" : initials(name)}
          </span>
          <span className="font-semibold">{name}</span>
          <span className="text-sm text-muted-foreground">
            {openCount} отворени
          </span>
          {late ? (
            <span className="text-sm font-semibold text-destructive">
              {late} просрочена
            </span>
          ) : null}
          <span aria-hidden className="ml-auto text-muted-foreground">
            {collapsed ? "›" : "⌄"}
          </span>
        </button>
      ) : null}
      {collapsed ? null : (
        <ul className="divide-y border-t">
          {tasks.map((task) => {
            const overdue = isOverdue(task, today);
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left hover:bg-muted/50 sm:grid-cols-[1fr_12rem_6rem_7rem]"
                >
                  <span
                    className={cn(
                      "font-medium",
                      task.status === "done" &&
                        "text-muted-foreground line-through",
                    )}
                  >
                    {task.title}
                  </span>
                  {fixedProject ? (
                    <span className="hidden sm:block" />
                  ) : (
                    <span
                      className={cn(
                        "hidden w-fit rounded-md px-2 py-0.5 text-xs font-semibold sm:block",
                        projectTone(task.projectId),
                      )}
                    >
                      {task.projectName}
                    </span>
                  )}
                  <span
                    className={cn(
                      "text-sm text-muted-foreground",
                      overdue && "font-semibold text-destructive",
                    )}
                  >
                    {task.dueOn ? formatDue(task.dueOn, today) : "—"}
                  </span>
                  <span className="w-fit bg-muted px-2.5 py-0.5 text-xs">
                    {taskStatusLabels[task.status]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
