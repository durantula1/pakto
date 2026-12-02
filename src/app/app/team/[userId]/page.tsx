import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CalendarDays, Mail } from "lucide-react";

import { MemberAccess } from "@/components/team/member-access";
import { Badge } from "@/components/ui/badge";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { BreadcrumbCurrent } from "@/components/workspace/app-breadcrumb";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { DetailHeader } from "@/components/workspace/detail-header";
import { EmptyState, PageShell } from "@/components/workspace/page/page-shell";
import { PRESETS, roleLabel } from "@/lib/authz/permissions";
import { requireOwner } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  disableTeamMemberAction,
  requestOwnerChangeAction,
} from "@/modules/team/actions";
import { getTeamMember } from "@/modules/team/queries";
import { orForbidden } from "@/lib/authz/page-access";

const joinedFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

export async function generateMetadata({
  params,
}: PageProps<"/app/team/[userId]">): Promise<Metadata> {
  const [{ userId }, context] = await Promise.all([
    params,
    requireTenantContext(),
  ]);
  // The page is owner-only, so nobody else learns a colleague's name from the tab.
  const member =
    context.role === "owner"
      ? await getTeamMember(context.organizationId, userId)
      : null;
  return { title: member?.displayName ?? member?.email ?? "Екип" };
}

export default async function TeamMemberPage({
  params,
}: PageProps<"/app/team/[userId]">) {
  const [{ userId }, context] = await Promise.all([
    params,
    requireTenantContext(),
  ]);
  const legal = context.features.vertical === "legal";
  const officeLabel = legal ? "Адвокат" : PRESETS.office.label;
  await orForbidden(requireOwner(context));
  const member = await getTeamMember(context.organizationId, userId);
  if (!member) notFound();
  const name = member.displayName ?? member.email ?? "Служител";
  const active = member.status === "active";
  const isSelf = member.userId === context.userId;

  return (
    <PageShell>
      <BreadcrumbCurrent label={name} />
      <DetailHeader
        inBreadcrumb
        backHref="/app/team"
        backLabel="Екип"
        title={name}
        status={
          <>
            <Badge variant={active ? "approved" : "outline"}>
              {active ? "Активен" : "Без достъп"}
            </Badge>
            {active ? (
              <Badge className="bg-ink text-paper">
                {roleLabel(member, context.features.vertical === "legal")}
              </Badge>
            ) : null}
          </>
        }
        metadata={
          <>
            {member.email ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Mail className="size-4 shrink-0" />{" "}
                <span className="truncate">{member.email}</span>
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0" /> в екипа от{" "}
              {joinedFormat.format(member.joinedAt)}
            </span>
          </>
        }
      />

      {!active ? (
        <EmptyState
          illustration={false}
          title={
            legal
              ? "Този човек няма достъп до кантората."
              : "Този човек няма достъп до фирмата."
          }
          description={
            legal
              ? "Правата и делата вече не важат."
              : "Правата и проектите вече не важат."
          }
        />
      ) : member.role === "owner" ? (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="text-sm font-semibold">Права</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {legal
                ? "Собственикът има всички права и вижда всички текущи и бъдещи дела на кантората."
                : "Собственикът има всички права и вижда всички текущи и бъдещи проекти на фирмата."}
            </p>
          </section>
          <AccessCard>
            {isSelf ? (
              <p className="text-sm text-muted-foreground">
                Това е твоят профил. Ролята на собственик се сменя от друг
                собственик.
              </p>
            ) : (
              // Two explicit choices, each asked once more: nothing is preselected, and the other owner still has to confirm.
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted-foreground">
                  Промяната на собственик чака потвърждение от друг собственик.
                </p>
                <ConfirmDialog
                  trigger={
                    <Button type="button" variant="outline">
                      Предложи роля „{officeLabel}“
                    </Button>
                  }
                  tone="default"
                  title={`Да предложа ли ${name} да стане ${officeLabel}?`}
                  description="Губи правата на собственик, когато друг собственик потвърди. Можеш да оттеглиш предложението от „Екип“ → „За потвърждение“."
                  confirmLabel="Предложи"
                  action={requestOwnerChangeAction}
                  fields={{
                    targetUserId: member.userId,
                    requestedRole: "office",
                  }}
                  success="Предложението е изпратено"
                />
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      className="text-destructive"
                    >
                      Предложи премахване от екипа
                    </Button>
                  }
                  title={`Да предложа ли премахване на ${name}?`}
                  description="Достъпът спира, когато друг собственик потвърди. Можеш да оттеглиш предложението от „Екип“ → „За потвърждение“."
                  confirmLabel="Предложи премахване"
                  action={requestOwnerChangeAction}
                  fields={{
                    targetUserId: member.userId,
                    requestedRole: "remove",
                  }}
                  success="Предложението е изпратено"
                />
              </div>
            )}
          </AccessCard>
        </div>
      ) : (
        <MemberAccess
          userId={member.userId}
          initialPermissions={member.permissions}
          initialAllProjects={member.allProjects}
          initialProjects={member.projects}
        >
          <AccessCard>
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Собственикът има всички права. Ако{" "}
                {legal ? "кантората" : "фирмата"} има и друг собственик,
                промяната чака неговото потвърждение.
              </p>
              <ActionForm
                action={requestOwnerChangeAction}
                success="Предложението е изпратено"
              >
                <input
                  type="hidden"
                  name="targetUserId"
                  value={member.userId}
                />
                <input type="hidden" name="requestedRole" value="owner" />
                <ActionSubmit variant="outline" className="w-full">
                  Предложи за собственик
                </ActionSubmit>
              </ActionForm>
            </div>
            <div className="flex flex-col gap-2 border-t pt-4">
              <h3 className="text-xs font-semibold tracking-wide text-destructive uppercase">
                Премахване от екипа
              </h3>
              <p className="text-sm text-muted-foreground">
                {legal
                  ? "Спира достъпа веднага. Делата, документите и бележките, които е създал, остават."
                  : "Спира достъпа веднага. Офертите и бележките, които е създал, остават."}
              </p>
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="self-start"
                  >
                    Премахни достъпа
                  </Button>
                }
                title={`Да премахна ли достъпа на ${name}?`}
                description="Достъпът спира веднага. Офертите и бележките, които е създал, остават във фирмата."
                confirmLabel="Премахни достъпа"
                action={disableTeamMemberAction}
                fields={{ userId: member.userId }}
                success="Достъпът е отнет"
              />
            </div>
          </AccessCard>
        </MemberAccess>
      )}
    </PageShell>
  );
}

function AccessCard({ children }: { children: ReactNode }) {
  return (
    <section
      aria-label="Достъп"
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4"
    >
      <h2 className="text-sm font-semibold">Достъп</h2>
      {children}
    </section>
  );
}
