"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CheckCheck,
  Circle,
  EllipsisVertical,
  Eye,
  Pencil,
  Percent,
  RotateCcw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { useVertical } from "@/components/workspace/terms-provider";
import { InterestCalculator } from "@/components/cases/interest-calculator";
import type { LegalRate } from "@/lib/legal-interest";
import {
  moveProjectAction,
  updateProjectDetailsAction,
} from "@/modules/projects/actions";

type Move = "complete" | "reopen" | "archive" | "restore";

const generalMoves: Record<
  Move,
  {
    label: string;
    icon: typeof Archive;
    title: string;
    description: string;
    confirm: string;
    success: string;
  }
> = {
  complete: {
    label: "Приключи проекта",
    icon: CheckCheck,
    title: "Да приключа ли проекта?",
    description:
      "Клиентът вижда, че проектът е приключен, и спира да получава напомняния. Плащания и въпроси остават възможни. Можеш да го отвориш отново.",
    confirm: "Приключи",
    success: "Проектът е приключен",
  },
  reopen: {
    label: "Отвори отново",
    icon: RotateCcw,
    title: "Да отворя ли проекта отново?",
    description:
      "Проектът става активен: отново можеш да пращаш оферти и да местиш етапи.",
    confirm: "Отвори",
    success: "Проектът е отворен отново",
  },
  archive: {
    label: "Архивирай",
    icon: Archive,
    title: "Да архивирам ли проекта?",
    description:
      "Изчезва от списъците и става само за четене. Клиентът продължава да вижда портала за справка.",
    confirm: "Архивирай",
    success: "Проектът е в архива",
  },
  restore: {
    label: "Върни от архива",
    icon: ArchiveRestore,
    title: "Да върна ли проекта от архива?",
    description: "Връща се в списъка като приключен.",
    confirm: "Върни",
    success: "Проектът е върнат",
  },
};

const legalMoves: typeof generalMoves = {
  complete: {
    label: "Приключи делото",
    icon: CheckCheck,
    title: "Да приключа ли делото?",
    description:
      "Клиентът вижда, че делото е приключено, и спира да получава напомняния. Документите и хонорарите остават. Можеш да го отвориш отново.",
    confirm: "Приключи",
    success: "Делото е приключено",
  },
  reopen: {
    label: "Отвори отново",
    icon: RotateCcw,
    title: "Да отворя ли делото отново?",
    description:
      "Делото става активно: отново можеш да добавяш заседания, срокове и хонорари.",
    confirm: "Отвори",
    success: "Делото е отворено отново",
  },
  archive: {
    label: "Архивирай",
    icon: Archive,
    title: "Да архивирам ли делото?",
    description:
      "Изчезва от списъците и става само за четене. Клиентът продължава да вижда портала за справка.",
    confirm: "Архивирай",
    success: "Делото е в архива",
  },
  restore: {
    label: "Върни от архива",
    icon: ArchiveRestore,
    title: "Да върна ли делото от архива?",
    description: "Връща се в списъка като приключено.",
    confirm: "Върни",
    success: "Делото е върнато",
  },
};

/** The same steps for a matter outside court. */
const outsideMoves: typeof generalMoves = {
  complete: {
    ...legalMoves.complete,
    label: "Приключи казуса",
    title: "Да приключа ли казуса?",
    description:
      "Клиентът вижда, че казусът е приключен, и спира да получава напомняния. Документите и хонорарите остават. Можеш да го отвориш отново.",
    success: "Казусът е приключен",
  },
  reopen: {
    ...legalMoves.reopen,
    title: "Да отворя ли казуса отново?",
    description:
      "Казусът става активен: отново можеш да добавяш срещи, срокове и хонорари.",
    success: "Казусът е отворен отново",
  },
  archive: {
    ...legalMoves.archive,
    title: "Да архивирам ли казуса?",
    success: "Казусът е в архива",
  },
  restore: {
    ...legalMoves.restore,
    title: "Да върна ли казуса от архива?",
    description: "Връща се в списъка като приключен.",
    success: "Казусът е върнат",
  },
};

/**
 * The project's secondary actions: edit its details and move it through its lifecycle
 * (active → completed → archived). Kept in one menu so the header stays on one line.
 */
export function ProjectMenu({
  project,
  canManage,
  isOwner,
  openItems,
  interest,
  outsideCourt = false,
}: {
  /** A law firm's matter outside court reads "казус". */
  outsideCourt?: boolean;
  project: {
    id: string;
    name: string;
    siteAddress: string;
    reference: string | null;
    status: "active" | "completed" | "archived";
  };
  canManage: boolean;
  isOwner: boolean;
  /** What is still open, listed before completing ("2 етапа не са завършени"), each linking to where it is handled. */
  openItems: { label: string; href: string }[];
  /** Law firms: the interest and state-fee calculator lives here, out of the case's way. */
  interest?: { rates: LegalRate[]; today: string; canSave: boolean };
}) {
  const [open, setOpen] = useState<"edit" | "interest" | Move | null>(null);
  const legal = useVertical() === "legal";
  const router = useRouter();
  const moves = outsideCourt ? outsideMoves : legal ? legalMoves : generalMoves;
  const available: Move[] =
    project.status === "active"
      ? ["complete"]
      : project.status === "completed"
        ? ["reopen", ...(isOwner ? ["archive" as const] : [])]
        : isOwner
          ? ["restore"]
          : [];
  const items = [
    ...(canManage && project.status !== "archived"
      ? [{ id: "edit", label: "Редактирай данните", icon: Pencil }]
      : []),
    ...(canManage
      ? available.map((move) => ({
          id: move,
          label: moves[move].label,
          icon: moves[move].icon,
        }))
      : []),
    ...(interest
      ? [{ id: "interest", label: "Изчисли лихва и такса", icon: Percent }]
      : []),
    ...(legal && isOwner
      ? [
          {
            id: "access",
            label: outsideCourt
              ? "Кой е отварял казуса"
              : "Кой е отварял делото",
            icon: Eye,
          },
        ]
      : []),
  ];
  if (!items.length) return null;
  const move =
    open && open !== "edit" && open !== "interest" ? moves[open] : null;
  const close = () => setOpen(null);
  return (
    <>
      <DropdownMenuTrigger>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8 bg-card"
          aria-label={
            outsideCourt
              ? "Още действия за казуса"
              : legal
                ? "Още действия за делото"
                : "Още действия за проекта"
          }
        >
          <EllipsisVertical className="size-4" />
        </Button>
        <DropdownMenu
          placement="bottom end"
          onAction={(key) =>
            key === "access"
              ? router.push(`/app/projects/${project.id}/access`)
              : setOpen(key as "edit" | "interest" | Move)
          }
          className="min-w-56"
        >
          {items.map((item) => (
            <DropdownMenuItem
              key={item.id}
              id={item.id}
              textValue={item.label}
              className="min-h-11 gap-2"
            >
              <item.icon className="size-4" /> {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenu>
      </DropdownMenuTrigger>

      {interest ? (
        <InterestCalculator
          projectId={project.id}
          rates={interest.rates}
          today={interest.today}
          canSave={interest.canSave}
          open={open === "interest"}
          onOpenChange={(value) => setOpen(value ? "interest" : null)}
        />
      ) : null}

      <Dialog
        isOpen={open === "edit"}
        onOpenChange={(value) => !value && close()}
        className="sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>
            {outsideCourt
              ? "Данни на казуса"
              : legal
                ? "Данни на делото"
                : "Данни на проекта"}
          </DialogTitle>
          <DialogDescription>
            {outsideCourt
              ? "Името и институцията се виждат и в портала на клиента. Входящият номер се сменя в „Производства“."
              : legal
                ? "Името и съдът се виждат и в портала на клиента. Номерът на делото се сменя в „Производства“."
                : "Името и адресът се виждат и в портала на клиента."}
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={updateProjectDetailsAction}
          success={
            outsideCourt
              ? "Казусът е записан"
              : legal
                ? "Делото е записано"
                : "Проектът е записан"
          }
          onSuccess={close}
          className="grid gap-3"
        >
          <input type="hidden" name="projectId" value={project.id} />
          <Field>
            <FieldLabel htmlFor="project-name">Име</FieldLabel>
            <Input
              id="project-name"
              name="name"
              required
              minLength={2}
              maxLength={160}
              defaultValue={project.name}
              autoFocus
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="project-address">
              {legal ? "Съд или орган (по желание)" : "Адрес"}
            </FieldLabel>
            <Input
              id="project-address"
              name="siteAddress"
              required={!legal}
              minLength={legal ? undefined : 3}
              maxLength={300}
              defaultValue={project.siteAddress}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="project-reference">
              Вътрешен номер (по желание)
            </FieldLabel>
            <Input
              id="project-reference"
              name="reference"
              maxLength={80}
              defaultValue={project.reference ?? ""}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose>Отказ</DialogClose>
            <ActionSubmit>Запази</ActionSubmit>
          </div>
        </ActionForm>
      </Dialog>

      <Dialog
        isOpen={!!move}
        onOpenChange={(value) => !value && close()}
        className="sm:max-w-md"
      >
        {move && open && open !== "edit" ? (
          <>
            <DialogHeader>
              <DialogTitle>{move.title}</DialogTitle>
              <DialogDescription>{move.description}</DialogDescription>
            </DialogHeader>
            {open === "complete" && openItems.length ? (
              <section>
                <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
                  Още отворено · {openItems.length}
                </p>
                <ul className="mt-1.5 divide-y divide-dashed border-y border-dashed text-sm">
                  {openItems.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={close}
                        className="group flex items-center gap-2.5 py-2 hover:text-blue"
                      >
                        <Circle
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">{item.label}</span>
                        <ArrowRight
                          className="size-3.5 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-blue"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Не пречат на приключването, но клиентът ще ги вижда като
                  незавършени.
                </p>
              </section>
            ) : null}
            <ActionForm
              action={moveProjectAction}
              success={move.success}
              onSuccess={close}
              className="flex justify-end gap-2"
            >
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="move" value={open} />
              <DialogClose>Отказ</DialogClose>
              <ActionSubmit>{move.confirm}</ActionSubmit>
            </ActionForm>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
