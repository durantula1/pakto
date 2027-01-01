import type { Metadata } from "next";
import { sofiaTodayIso } from "@/lib/sofia-today";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Contact, Lock, MapPin, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BreadcrumbCurrent } from "@/components/workspace/app-breadcrumb";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DetailPanels,
  DetailSections,
  DetailTabs,
  type DetailSection,
} from "@/components/workspace/detail-tabs";
import {
  loadNotes,
  NotesSection,
  NotesSectionSkeleton,
} from "@/components/notes/notes-section";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { RowSummary } from "@/components/workspace/row-summary";
import { DetailHeader } from "@/components/workspace/detail-header";
import { seesClients } from "@/modules/clients/access";
import { PageShell } from "@/components/workspace/page/page-shell";
import { StatCard } from "@/components/workspace/stat-card";
import { ProjectDashboard } from "@/components/projects/project-dashboard";
import { formatDay } from "@/modules/change-orders/labels";
import { ListPagination } from "@/components/workspace/list-filters";
import {
  PaymentClaimsBlock,
  PaymentDisputesAlert,
} from "@/components/projects/project-controls";
import {
  ProjectPaymentsSummary,
  ProjectWorkSummary,
} from "@/components/projects/project-summary";
import { isOverdue } from "@/modules/tasks/labels";
import { TaskBoard } from "@/components/tasks/task-board";
import {
  canAssignTasks,
  listAssignablePeople,
  listTaskStages,
  listTasks,
} from "@/modules/tasks/queries";
import { ClientAccess } from "@/components/projects/client-access";
import { ClientChoices } from "@/components/projects/client-choices";
import { listProjectChoices } from "@/modules/client-choices/queries";
import { ProjectMenu } from "@/components/projects/project-menu";
import { CountPill } from "@/components/workspace/tab-count";
import {
  requireTenantContext,
  type TenantContext,
} from "@/lib/authz/tenant-context";
import { can } from "@/lib/authz/permissions";
import { requireProjectCapability } from "@/lib/authz/project-access";
import { listPaymentInbox } from "@/modules/projects/payment-inbox";
import { lastPage, pageOffset, parsePage } from "@/lib/pagination";
import {
  countChangeOrders,
  listChangeOrders,
} from "@/modules/change-orders/queries";
import { documentCode } from "@/modules/change-orders/labels";
import {
  getProject,
  getProjectTitle,
  listProjectContacts,
} from "@/modules/projects/queries";
import { offerLabel } from "@/modules/projects/scope";
import { formatCents, getProjectState } from "@/modules/projects/state";
import { cn } from "@/lib/utils";
import {
  projectStatLabels,
  projectStatsClassName,
  projectStatusBadgeVariants,
  projectStatusLabel,
  projectTabLabels,
} from "./project-skeleton";
import { formatAmount } from "@/lib/money";
import { orForbidden } from "@/lib/authz/page-access";
import { currencySymbol } from "@/lib/money";
import { isUuid } from "@/lib/uuid";
import { getCaseParties } from "@/modules/cases/party-queries";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { CaseOpened } from "@/components/cases/case-opened";
import { listLegalRates } from "@/modules/interest/rates";
import { documentTemplates } from "@/modules/documents/templates";
import { dateOnly, dateWithTime } from "@/lib/dates";
import { termsFor } from "@/lib/terms";
import { CaseCosts } from "@/components/cases/case-costs";
import { CaseFees } from "@/components/cases/case-fees";
import {
  CaseDeadlines,
  CaseOverview,
  CaseProceedings,
  NextUp,
} from "@/components/cases/case-file";
import { CaseParties } from "@/components/cases/case-parties";
import { DocumentRequests } from "@/components/cases/document-requests";
import { DocumentStatusBadge } from "@/components/change-orders/document-status-badge";
import { WorkPhotos } from "@/components/documents/work-photos";
import { DocumentStore } from "@/components/documents/document-store";
import {
  hasClientLink,
  listDocumentRequests,
} from "@/modules/document-requests/queries";
import { listCustomKinds } from "@/modules/cases/custom-kinds";
import { listFeePayments } from "@/modules/cases/fee-queries";
import { getCaseCosts } from "@/modules/cases/cost-queries";
import { getCaseFile } from "@/modules/cases/queries";
import { canCarryDeadline, suggestDeadline } from "@/modules/epep/acts";
import { getCaseLinks } from "@/modules/cases/link-queries";
import { listProjectEvents } from "@/modules/calendar/queries";
import { eventFormOptions, toEventView } from "@/modules/calendar/view";
import {
  listProjectDocuments,
  listWorkPhotos,
  organizationStorageUsed,
} from "@/modules/documents/queries";
import {
  defaultFolders,
  ORGANIZATION_QUOTA_BYTES,
} from "@/modules/documents/config";

const sinceFormat = new Intl.DateTimeFormat("bg-BG", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Sofia",
});
const dayFormat = dateOnly;
const tabs = [
  "overview",
  "case",
  "deadlines",
  "proceedings",
  "parties",
  "files",
  "documents",
  "work",
  "choices",
  "tasks",
  "payments",
  "notes",
] as const;
const DOCUMENTS_PAGE_SIZE = 10;

export async function generateMetadata({
  params,
}: PageProps<"/app/projects/[projectId]">): Promise<Metadata> {
  const [{ projectId }, context] = await Promise.all([
    params,
    requireTenantContext(),
  ]);
  return { title: (await getProjectTitle(context, projectId)) ?? "Проекти" };
}

export default async function ProjectPage({
  params,
  searchParams,
}: PageProps<"/app/projects/[projectId]">) {
  const [{ projectId }, query, context] = await Promise.all([
    params,
    searchParams,
    requireTenantContext(),
  ]);
  if (!isUuid(projectId)) notFound();
  const offersPage = parsePage(query.offersPage);
  const changesPage = parsePage(query.changesPage);
  const notesPage = parsePage(query.notesPage);
  // Started now, with the reads below, and streamed into their tabs behind their own skeletons.
  const canNotes = can(context, "notes.view");
  const notes = canNotes
    ? loadNotes(context.organizationId, { projectId }, notesPage)
    : null;
  const documents = loadProjectDocuments(
    context,
    projectId,
    offersPage,
    changesPage,
  );
  // One parallel round: the access check runs with the reads, and nothing is rendered unless it passes.
  const [
    member,
    project,
    offersTotal,
    state,
    inbox,
    contacts,
    projectTasks,
    taskPeople,
    taskStages,
    choices,
    workPhotos,
  ] = await Promise.all([
    orForbidden(requireProjectCapability(context, projectId, "view")),
    getProject(context.organizationId, projectId),
    countChangeOrders({ context, projectId, documentKind: "offer" }),
    getProjectState(context.organizationId, projectId),
    listPaymentInbox(context.organizationId, projectId),
    listProjectContacts(projectId),
    context.features.tasks
      ? listTasks(context, { projectId, includeOldDone: true })
      : Promise.resolve([]),
    context.features.tasks
      ? listAssignablePeople(context, projectId)
      : Promise.resolve([]),
    context.features.tasks
      ? listTaskStages(context, projectId)
      : Promise.resolve([]),
    listProjectChoices(context.organizationId, projectId, {
      includeCanceled: true,
    }),
    context.features.vertical === "legal"
      ? Promise.resolve([])
      : listWorkPhotos(context.organizationId, projectId),
  ]);
  if (!project || !state) notFound();
  // A law firm's case has its own file ("Досие": proceedings, hearings, deadlines) and file store.
  const legal = context.features.vertical === "legal";
  const terms = termsFor(context.features.vertical);
  const offersOn = context.features.offers;
  const [
    caseFile,
    caseEvents,
    eventOptions,
    storeDocuments,
    storageUsed,
    caseLinkList,
    casePartyData,
    legalRates,
    documentRequestList,
    clientLinked,
    customKinds,
    caseCostData,
    feePayments,
  ] = legal
    ? await Promise.all([
        getCaseFile(context.organizationId, projectId),
        context.features.calendar
          ? listProjectEvents(context.organizationId, projectId)
          : Promise.resolve([]),
        eventFormOptions(context),
        listProjectDocuments(context.organizationId, projectId),
        organizationStorageUsed(context.organizationId),
        getCaseLinks(context, projectId),
        getCaseParties(context.organizationId, projectId),
        listLegalRates(),
        listDocumentRequests(context.organizationId, projectId),
        hasClientLink(projectId),
        listCustomKinds(context.organizationId),
        getCaseCosts(context.organizationId, projectId),
        listFeePayments(context.organizationId, projectId),
      ])
    : [null, [], null, [], 0, [], null, [], [], false, [], null, []];
  const { disputes, claims } = inbox;
  const notesTotal = notes?.total ?? null;
  // Tab counts are known before the tabs render: React Aria also renders tab items into a hidden template on the
  // server, and a Suspense boundary there streams into nodes the browser cannot find (hydration error #418).
  const notesCount = await (notesTotal ?? 0);
  const path = `/app/projects/${projectId}`;
  // A law firm's case has its own tabs: Досие, Файлове, Хонорари, Задачи and Бележки, none of the offer ones.
  const legalTabs = [
    "case",
    "deadlines",
    "proceedings",
    "parties",
    "files",
    "payments",
    "tasks",
    "notes",
  ];
  const tab =
    tabs.find((item) => item === query.tab) ?? (legal ? "case" : "overview");
  const active = project.status === "active";
  const canManage = can(member, "milestones.manage") && active;
  const canSend = can(member, "documents.send");
  const canOffer = offersOn && can(member, "offers.edit") && active;
  const canDraft = offersOn && can(member, "changes.draft") && active;
  // The "Финанси" module off (Settings → Company → Modules): no payment plan or payments on the project.
  const canRecordPayments =
    context.features.finance &&
    can(member, "payments.record") &&
    project.status !== "archived";
  const showPayments =
    context.features.finance &&
    (can(member, "payments.record") || can(member, "finance.view"));
  // A law firm sees fee proposals and their payments in one "Хонорари" tab.
  const feesTogether = legal && offersOn && showPayments;
  const caseFees = state.unassigned.installments.map((item) => ({
    id: item.id,
    title: item.title,
    amountMinor: Number(item.remainingMinor + item.receivedMinor),
    receivedMinor: Number(item.receivedMinor),
    dueOn: item.hasDueDate ? item.dueOn : null,
    requested: Boolean(item.confirmationRequestedAt),
    confirmedOn: item.clientConfirmedAt
      ? dateWithTime.format(item.clientConfirmedAt)
      : null,
    remindedOn: item.clientRemindedAt
      ? dateOnly.format(item.clientRemindedAt)
      : null,
    payments: feePayments.filter(
      (payment) => payment.installmentId === item.id,
    ),
  }));
  const isOwner = member.role === "owner";
  const today = sofiaTodayIso();

  const inForce = state.offersInForce;
  // Something is agreed: an offer in force, or a payment plan agreed without an offer.
  const agreed = inForce.length > 0 || state.unassigned.installments.length > 0;
  const pendingClaims = claims.map((claim) => ({
    ...claim,
    offerLabel: claim.offerId
      ? offerLabel(
          state.offers.find((offer) => offer.id === claim.offerId) ?? {
            sequenceNumber: 0,
            title: "",
          },
        )
      : null,
    installmentTitle: claim.installmentId
      ? (state.installments.find((item) => item.id === claim.installmentId)
          ?.title ?? null)
      : null,
    installmentKind: claim.installmentId
      ? (state.installments.find((item) => item.id === claim.installmentId)
          ?.kind ?? null)
      : null,
  }));
  // Receipts can be dated in the future, so the range ends at whichever is later: today or the last receipt.
  const allReceiptsHref =
    can(member, "finance.view") &&
    state.receiptsTotal > state.receipts.length &&
    state.firstReceiptOn
      ? `/app/finance?${new URLSearchParams({ projectId, from: state.firstReceiptOn, to: state.lastReceiptOn && state.lastReceiptOn > today ? state.lastReceiptOn : today })}`
      : null;
  const paidPercent =
    state.contractMinor > 0n
      ? Number(
          (state.paidMinor * 100n + state.contractMinor / 2n) /
            state.contractMinor,
        )
      : null;
  const overdueMinor = state.installments
    .filter((item) => item.dueOn < today && item.remainingMinor > 0n)
    .reduce((sum, item) => sum + item.remainingMinor, 0n);
  const daysToDeadline = state.deadline
    ? Math.round((Date.parse(state.deadline) - Date.parse(today)) / 86_400_000)
    : null;
  const openStages = state.milestones.filter(
    (item) => item.status !== "completed",
  ).length;
  // Named one by one: "an offer is not accepted" read as an unapproved offer, when it meant the work was not handed over.
  const named = (
    kind: "offer" | "change",
    sequenceNumber: number,
    title: string,
  ) => `${documentCode(kind, sequenceNumber)} „${title}“`;
  const handover: Partial<Record<(typeof inForce)[number]["status"], string>> =
    {
      in_force: "още не е предадена на клиента",
      in_progress: "още не е предадена на клиента",
      awaiting_acceptance: "чака клиентът да я приеме",
      issues: "има забележки от клиента",
    };
  const here = `/app/projects/${projectId}`;
  // Questions to the client (tab "Избори"): shown when there are some or the person can ask one.
  const showChoices = choices.length > 0 || (canSend && active);
  const openChoices = choices.filter(
    (item) => !item.answer && !item.canceledAt,
  ).length;
  const openItems = [
    ...(openStages
      ? [
          {
            label:
              openStages === 1
                ? "1 етап не е завършен"
                : `${openStages} етапа не са завършени`,
            href: `${here}?tab=work`,
          },
        ]
      : []),
    ...(showPayments && state.remainingMinor > 0n && agreed
      ? [
          {
            label: `${formatCents(state.remainingMinor, state.currency)} не са платени`,
            href: `${here}?tab=payments`,
          },
        ]
      : []),
    ...state.pendingDocuments.map((item) => ({
      label: `${named(item.kind, item.sequenceNumber, item.title)} чака решение от клиента`,
      href: `/app/offers/${item.id}`,
    })),
    ...(openChoices
      ? [
          {
            label:
              openChoices === 1
                ? "1 въпрос чака отговор от клиента"
                : `${openChoices} въпроса чакат отговор от клиента`,
            href: `${here}?tab=choices`,
          },
        ]
      : []),
    ...inForce.flatMap((offer) =>
      handover[offer.status]
        ? [
            {
              label: `Работата по ${named("offer", offer.sequenceNumber, offer.title)} ${handover[offer.status]}`,
              href: `/app/offers/${offer.id}?tab=stages`,
            },
          ]
        : [],
    ),
  ];
  const showTasks = context.features.tasks;
  const openTab = legal
    ? legalTabs.includes(tab) &&
      !(tab === "payments" && !showPayments) &&
      !(tab === "tasks" && !showTasks) &&
      !(tab === "notes" && !canNotes)
      ? tab
      : "case"
    : tab === "case" ||
        tab === "files" ||
        (tab === "documents" && !offersOn) ||
        (tab === "payments" && !showPayments) ||
        (tab === "notes" && !canNotes) ||
        (tab === "tasks" && !showTasks) ||
        (tab === "choices" && !showChoices)
      ? "overview"
      : tab;
  // With the client portal switched off there are no links to hand out.
  const clientAccess = (row: boolean) =>
    context.features.portalMode === "off" ? null : (
      <ClientAccess
        projectId={projectId}
        contacts={contacts}
        canEdit={canSend && project.status !== "archived"}
        isOwner={isOwner}
        defaultOpen={!row && query.panel === "client"}
        legal={legal}
        row={row}
      />
    );

  // A law firm's case: the same views feed the overview and each section tab.
  const caseProceedingViews = (caseFile?.proceedings ?? []).map((item) => ({
    ...item,
    epep: {
      linked: item.epepLinked,
      judge: item.epepJudge,
      gid: item.epepGid,
      syncedAt: item.epepSyncedAt
        ? dateWithTime.format(item.epepSyncedAt)
        : null,
      error: item.epepSyncError,
      failures: item.epepFailCount,
      filing: item.filingNumber
        ? {
            number: `${item.filingNumber}/${item.filingYear}`,
            court: item.filingCourt,
            checkedAt: item.filingCheckedAt
              ? dateWithTime.format(item.filingCheckedAt)
              : null,
            note: item.filingNote,
          }
        : null,
      acts: item.acts.map((act) => ({
        id: act.id,
        kind: act.kind,
        number: act.number,
        signedOn: act.signedOn,
        inPowerOn: act.inPowerOn,
        documentId: act.documentId,
        missing: act.fileState === "missing",
        deadlineOn: act.deadlineOn ? dateOnly.format(act.deadlineOn) : null,
        // A button for the deadline, where the act can carry one and there is a calendar to put it in.
        suggested:
          context.features.calendar &&
          !act.inPowerOn &&
          canCarryDeadline(act.kind)
            ? (suggestDeadline(
                act.kind,
                caseFile?.caseKind ?? "civil",
                item.instance,
              ) ?? "")
            : null,
      })),
    },
  }));
  // A matter outside court reads "казус" until a court proceeding is added.
  const outsideCourt = caseFile?.outsideCourt ?? false;
  const caseEventViews = legal ? caseEvents.map(toEventView) : [];
  const caseUpcoming = caseEventViews.filter(
    (event) => event.date >= today && event.status === "scheduled",
  ).length;
  const caseRequests = legal
    ? documentRequestList.filter((item) => item.status !== "cancelled")
    : [];
  const documentsToReview = caseRequests.filter(
    (item) => item.status === "received",
  ).length;
  const caseParties = casePartyData ?? {
    parties: [],
    client: null,
    alerts: [],
  };
  const caseCanManage = canSend && project.status !== "archived";
  // Each case tab slides in briefly; nothing moves for people who turned motion off.
  const caseTabMotion =
    "pt-5 animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none";

  // The same tabs as rows for a phone, each with the one fact worth knowing before opening it.
  const plural = (count: number, one: string, many: string) =>
    `${count} ${count === 1 ? one : many}`;
  const openTasks = projectTasks.filter((item) => item.status !== "done");
  const lateTasks = openTasks.filter((item) => isOverdue(item, today)).length;
  const lateStages = state.milestones.filter(
    (item) => item.status !== "completed" && item.dueOn < today,
  ).length;
  const toConfirm = disputes.length + claims.length;
  const unpaidFees = caseFees.reduce(
    (sum, fee) => sum + Math.max(fee.amountMinor - fee.receivedMinor, 0),
    0,
  );
  const costsSection = caseCostData ? (
    <CaseCosts
      projectId={projectId}
      costs={caseCostData.costs}
      listedOn={
        caseCostData.listedAt ? dateOnly.format(caseCostData.listedAt) : null
      }
      stale={caseCostData.stale}
      paidFees={caseFees
        .filter((fee) => fee.receivedMinor > 0)
        .map((fee) => ({
          id: fee.id,
          title: fee.title,
          paidCents: fee.receivedMinor,
        }))}
      documents={storeDocuments.map((item) => ({
        id: item.id,
        name: item.name,
      }))}
      canManage={canRecordPayments && project.status !== "archived"}
    />
  ) : null;
  const activeProceeding = caseFile?.proceedings.findLast(
    (item) => item.status === "pending",
  );
  const paymentsSection: DetailSection = {
    id: "payments",
    label: legal ? terms.offers : projectTabLabels.payments,
    ...(toConfirm
      ? {
          note: disputes.length
            ? "Клиентът оспорва плащане"
            : "Клиентът отбеляза плащане, потвърди го",
          tone: "blue" as const,
        }
      : overdueMinor > 0n && !legal
        ? {
            note: `Просрочено ${formatCents(overdueMinor, state.currency)}`,
            tone: "late" as const,
          }
        : legal
          ? {
              note: caseFees.length
                ? unpaidFees
                  ? `Остава ${formatAmount(unpaidFees / 100)} €`
                  : "Всичко е платено"
                : "Още няма хонорар",
            }
          : {
              note: agreed
                ? `Платено ${formatCents(state.paidMinor, state.currency)} от ${formatCents(state.contractMinor, state.currency)}`
                : "Още няма договорена сума",
            }),
  };
  const notesSection: DetailSection[] = notesTotal
    ? [
        {
          id: "notes",
          label: projectTabLabels.notes,
          note: notesCount ? undefined : "Вижда ги само екипът",
          count: notesCount,
        },
      ]
    : [];
  const sections: DetailSection[] = legal
    ? [
        ...(caseFile
          ? [
              {
                id: "deadlines",
                label: "Срокове и заседания",
                note: caseUpcoming
                  ? plural(caseUpcoming, "предстоящо", "предстоящи")
                  : "Нищо предстоящо",
              },
            ]
          : []),
        {
          id: "files",
          label: "Документи",
          ...(documentsToReview
            ? {
                note: `${documentsToReview} за преглед от клиента`,
                tone: "blue" as const,
              }
            : {
                note: storeDocuments.length
                  ? plural(storeDocuments.length, "файл", "файла")
                  : "Още няма файлове",
              }),
        },
        ...(caseFile
          ? [
              {
                id: "parties",
                label: "Страни",
                ...(caseParties.alerts.length
                  ? {
                      note: `Има промяна при страна по ${outsideCourt ? "казуса" : "делото"}`,
                      tone: "late" as const,
                    }
                  : {
                      note:
                        caseParties.parties
                          .map((party) => party.name)
                          .join(", ") || "Още не са добавени",
                    }),
              },
              {
                id: "proceedings",
                label: "Производства",
                note: activeProceeding
                  ? [activeProceeding.caseNumber, activeProceeding.court]
                      .filter(Boolean)
                      .join(" · ") || "Без номер"
                  : caseFile.proceedings.length
                    ? plural(
                        caseFile.proceedings.length,
                        "производство",
                        "производства",
                      )
                    : "Още няма",
              },
            ]
          : []),
        ...(showPayments ? [paymentsSection] : []),
        ...(caseFile
          ? [
              {
                id: "case",
                label: "Какво се случи досега",
                note: `Всичко по ${outsideCourt ? "казуса" : "делото"}, подредено по дати`,
              },
            ]
          : []),
        ...notesSection,
      ]
    : [
        ...(offersOn
          ? [
              {
                id: "documents",
                label: "Оферти и промени",
                ...(state.pendingDocuments.length
                  ? {
                      note: plural(
                        state.pendingDocuments.length,
                        "чака клиента",
                        "чакат клиента",
                      ),
                      tone: "blue" as const,
                    }
                  : {
                      note: offersTotal
                        ? plural(offersTotal, "оферта", "оферти")
                        : "Още няма оферта",
                    }),
              },
            ]
          : []),
        {
          id: "work",
          label: projectTabLabels.work,
          ...(lateStages
            ? {
                note: plural(lateStages, "просрочен етап", "просрочени етапа"),
                tone: "late" as const,
              }
            : {
                note: openStages
                  ? `${plural(openStages, "етап", "етапа")} до края`
                  : state.milestones.length
                    ? "Всички етапи са завършени"
                    : "Етапи и снимки от работата",
              }),
        },
        ...(showTasks
          ? [
              {
                id: "tasks",
                label: projectTabLabels.tasks,
                ...(lateTasks
                  ? {
                      note: plural(lateTasks, "просрочена", "просрочени"),
                      tone: "late" as const,
                    }
                  : {
                      note: openTasks.length ? undefined : "Няма отворени",
                    }),
                count: openTasks.length,
              },
            ]
          : []),
        ...(showPayments ? [paymentsSection] : []),
        ...(showChoices
          ? [
              {
                id: "choices",
                label: "Въпроси към клиента",
                note: openChoices
                  ? plural(openChoices, "чака отговор", "чакат отговор")
                  : "Нищо не чака отговор",
              },
            ]
          : []),
        ...notesSection,
      ];
  // While a phone shows one section, the rest of the page's top makes room for it.
  const hideInSection = "max-md:group-has-data-section-open/detail:hidden";

  return (
    <PageShell className="group/detail max-md:gap-5">
      {legal ? <CaseOpened projectId={projectId} /> : null}
      <BreadcrumbCurrent label={project.name} />
      <DetailHeader
        inBreadcrumb
        compact
        backHref="/app/projects"
        backLabel={terms.projects}
        title={project.name}
        status={
          legal ? (
            <CaseStatusBadge
              status={project.status}
              suspended={caseFile?.proceedings.some(
                (item) => item.status === "suspended",
              )}
              reserved={caseFile?.proceedings.some(
                (item) => item.status === "pending" && item.reservedOn,
              )}
              className="h-6 px-2.5"
            />
          ) : (
            <Badge
              variant={
                projectStatusBadgeVariants[
                  project.status as keyof typeof projectStatusBadgeVariants
                ] ?? "secondary"
              }
              className="h-6 px-2.5"
            >
              {projectStatusLabel(project.status)}
            </Badge>
          )
        }
        metadata={
          <>
            {project.siteAddress ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-4" /> {project.siteAddress}
              </span>
            ) : null}
            {project.clientId && project.clientName ? (
              seesClients(context) ? (
                <Link
                  href={`/app/clients/${project.clientId}`}
                  className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
                >
                  <Contact className="size-4" /> {project.clientName}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Contact className="size-4" /> {project.clientName}
                </span>
              )
            ) : null}
            <span>от {sinceFormat.format(project.createdAt)}</span>
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canOffer && !legal ? (
              <Link
                href={`/app/offers/new?projectId=${project.id}`}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 px-2.5 text-sm font-medium max-md:hidden",
                  offersTotal
                    ? "border bg-card"
                    : "bg-primary text-primary-foreground",
                )}
              >
                <Plus className="size-4" /> {terms.newOffer}
              </Link>
            ) : null}
            {canDraft && inForce.length ? (
              <Link
                href={`/app/offers/changes/new?projectId=${project.id}`}
                className="inline-flex h-8 items-center gap-1.5 border bg-card px-2.5 text-sm font-medium max-md:hidden"
              >
                <Plus className="size-4" /> {terms.newChange}
              </Link>
            ) : null}
            <div className="max-md:hidden">{clientAccess(false)}</div>
            <ProjectMenu
              project={project}
              canManage={canSend}
              isOwner={isOwner}
              openItems={openItems}
              outsideCourt={outsideCourt}
              interest={
                legal
                  ? {
                      rates: legalRates,
                      today,
                      canSave: can(member, "notes.view"),
                    }
                  : undefined
              }
            />
          </div>
        }
      />
      {!active ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm"
        >
          <Lock className="size-4 shrink-0 text-muted-foreground" />
          <span>
            {legal
              ? project.status === "archived"
                ? `${outsideCourt ? "Казусът" : "Делото"} е в архива и е само за четене.`
                : `${outsideCourt ? "Казусът е приключен" : "Делото е приключено"}${project.completedAt ? ` на ${dayFormat.format(project.completedAt)}` : ""}. Отвори го отново от менюто, за да добавяш.`
              : project.status === "archived"
                ? "Проектът е в архива и е само за четене."
                : `Проектът е приключен${project.completedAt ? ` на ${dayFormat.format(project.completedAt)}` : ""}${project.completedAt ? "" : "."} Плащания и въпроси остават възможни; за нови оферти и етапи го отвори отново от менюто.`}
          </span>
        </p>
      ) : null}
      {/* On phones the same numbers are in the list of sections. */}
      {legal ? null : (
        <div className={cn(projectStatsClassName, "max-md:hidden")}>
          {/* Price, paid and remaining are finance: a role without "finance.view" sees the deadline only. */}
          {showPayments ? (
            <>
              <StatCard
                tone="mint"
                label={projectStatLabels.price}
                value={
                  agreed
                    ? formatCents(state.contractMinor, state.currency)
                    : "—"
                }
                hint={
                  inForce.length
                    ? inForce.length > 1
                      ? `${inForce.length} оферти${state.changes.length ? ` и ${state.changes.length} ${state.changes.length === 1 ? "промяна" : "промени"}` : ""}`
                      : state.changes.length
                        ? `Оферта и ${state.changes.length} ${state.changes.length === 1 ? "промяна" : "промени"}`
                        : "Основна оферта"
                    : agreed
                      ? "По платежния план"
                      : "Очаква одобрена оферта"
                }
              />
              <StatCard
                tone="teal"
                label={projectStatLabels.paid}
                value={formatCents(state.paidMinor, state.currency)}
                hint={
                  paidPercent !== null
                    ? `${paidPercent}% от договореното`
                    : `${state.receiptsTotal} ${state.receiptsTotal === 1 ? "плащане" : "плащания"}`
                }
              />
              <StatCard
                tone={overdueMinor > 0n ? "coral" : "sand"}
                label={
                  agreed && state.remainingMinor < 0n
                    ? "Надплатено"
                    : projectStatLabels.remaining
                }
                value={
                  agreed
                    ? formatCents(
                        state.remainingMinor < 0n
                          ? -state.remainingMinor
                          : state.remainingMinor,
                        state.currency,
                      )
                    : "—"
                }
                hint={
                  overdueMinor > 0n
                    ? `Просрочено ${formatCents(overdueMinor, state.currency)}`
                    : agreed && state.remainingMinor <= 0n
                      ? "Изплатено изцяло"
                      : "Няма просрочени вноски"
                }
              />
            </>
          ) : null}
          <StatCard
            tone={
              daysToDeadline !== null && daysToDeadline < 0 && active
                ? "coral"
                : "blue"
            }
            label={projectStatLabels.deadline}
            value={state.deadline ? formatDay(state.deadline) : "—"}
            hint={
              daysToDeadline === null
                ? "Очаква одобрение"
                : daysToDeadline > 0
                  ? `След ${daysToDeadline} ${daysToDeadline === 1 ? "ден" : "дни"}`
                  : daysToDeadline === 0
                    ? "Днес"
                    : `Изтекъл преди ${-daysToDeadline} ${daysToDeadline === -1 ? "ден" : "дни"}`
            }
          />
        </div>
      )}
      {showPayments ? (
        <div className={cn("empty:hidden", hideInSection)}>
          <PaymentDisputesAlert
            projectId={projectId}
            disputes={disputes}
            canResolve={canRecordPayments}
          />
        </div>
      ) : null}
      <DetailTabs key={tab} defaultTab={openTab} sections={sections}>
        <DetailSections
          lead={
            legal ? (
              <NextUp
                upcoming={caseEventViews.filter(
                  (event) =>
                    event.date >= today && event.status === "scheduled",
                )}
                proceedings={caseProceedingViews}
                today={today}
              />
            ) : state.deadline && active ? (
              <p className="text-sm">
                <span className="text-muted-foreground">Краен срок</span>{" "}
                <span
                  className={cn(
                    "font-semibold",
                    daysToDeadline !== null &&
                      daysToDeadline < 0 &&
                      "text-late",
                  )}
                >
                  {formatDay(state.deadline)}
                </span>
              </p>
            ) : null
          }
        >
          {clientAccess(true)}
        </DetailSections>
        <TabsList className="max-md:hidden">
          {legal ? <TabsTrigger id="case">Преглед</TabsTrigger> : null}
          {legal && caseFile ? (
            <TabsTrigger id="deadlines">
              Срокове
              {caseUpcoming ? <CountPill value={caseUpcoming} /> : null}
            </TabsTrigger>
          ) : null}
          {legal && caseFile ? (
            <TabsTrigger id="proceedings">
              Производства
              {caseFile.proceedings.length ? (
                <CountPill value={caseFile.proceedings.length} />
              ) : null}
            </TabsTrigger>
          ) : null}
          {legal && caseFile ? (
            <TabsTrigger id="parties">
              Страни
              {casePartyData?.alerts.length ? (
                <CountPill value={casePartyData.alerts.length} highlight />
              ) : casePartyData?.parties.length ? (
                <CountPill value={casePartyData.parties.length} />
              ) : null}
            </TabsTrigger>
          ) : null}
          {legal ? (
            <TabsTrigger id="files">
              Документи
              {documentsToReview ? (
                <CountPill value={documentsToReview} highlight />
              ) : storeDocuments.length ? (
                <CountPill value={storeDocuments.length} />
              ) : null}
            </TabsTrigger>
          ) : null}
          {!legal ? (
            <TabsTrigger id="overview">{projectTabLabels.overview}</TabsTrigger>
          ) : null}
          {offersOn ? (
            <TabsTrigger id="documents">
              {legal ? terms.offers : projectTabLabels.documents}
              {feesTogether && (disputes.length || claims.length) ? (
                <CountPill value={disputes.length + claims.length} highlight />
              ) : null}
            </TabsTrigger>
          ) : null}
          {!legal ? (
            <TabsTrigger id="work">{projectTabLabels.work}</TabsTrigger>
          ) : null}
          {showChoices && !legal ? (
            <TabsTrigger id="choices">
              {projectTabLabels.choices}
              {openChoices ? <CountPill value={openChoices} /> : null}
            </TabsTrigger>
          ) : null}
          {showTasks ? (
            <TabsTrigger id="tasks">
              {projectTabLabels.tasks}
              {projectTasks.some((item) => item.status !== "done") ? (
                <CountPill
                  value={
                    projectTasks.filter((item) => item.status !== "done").length
                  }
                />
              ) : null}
            </TabsTrigger>
          ) : null}
          {showPayments && !feesTogether ? (
            <TabsTrigger id="payments">
              {legal ? terms.offers : projectTabLabels.payments}
              {disputes.length || claims.length ? (
                <CountPill value={disputes.length + claims.length} highlight />
              ) : null}
            </TabsTrigger>
          ) : null}
          {notesTotal ? (
            <TabsTrigger id="notes">
              {projectTabLabels.notes}
              {notesCount ? <CountPill value={notesCount} /> : null}
            </TabsTrigger>
          ) : null}
        </TabsList>
        <DetailPanels>
          {legal && caseFile && eventOptions ? (
            <>
              <TabsContent id="case" className={caseTabMotion}>
                <CaseOverview
                  projectId={projectId}
                  proceedings={caseProceedingViews}
                  outsideCourt={outsideCourt}
                  events={caseEventViews}
                  requests={caseRequests}
                  options={eventOptions}
                  canManage={caseCanManage}
                  calendar={context.features.calendar}
                  today={today}
                />
              </TabsContent>
              <TabsContent id="deadlines" className={caseTabMotion}>
                <CaseDeadlines
                  projectId={projectId}
                  proceedings={caseProceedingViews}
                  events={caseEventViews}
                  options={eventOptions}
                  canManage={caseCanManage}
                  calendar={context.features.calendar}
                  today={today}
                />
              </TabsContent>
              <TabsContent id="proceedings" className={caseTabMotion}>
                <CaseProceedings
                  projectId={projectId}
                  caseKind={caseFile.caseKind}
                  customKind={caseFile.customKind}
                  outsideCourt={outsideCourt}
                  customKinds={customKinds}
                  proceedings={caseProceedingViews}
                  links={caseLinkList}
                  canManage={caseCanManage}
                  today={today}
                  share={
                    context.features.calendar &&
                    context.features.portalMode !== "off" &&
                    caseProceedingViews.some((item) => item.epep.linked)
                      ? {
                          on: caseFile.shareHearings,
                          hasEmail: contacts.some(
                            (item) => item.isPrimary && item.email,
                          ),
                        }
                      : null
                  }
                />
              </TabsContent>
              <TabsContent id="parties" className={caseTabMotion}>
                <div className="grid gap-10">
                  <CaseParties
                    projectId={projectId}
                    parties={caseParties.parties}
                    client={caseParties.client}
                    alerts={caseParties.alerts}
                    canManage={caseCanManage}
                  />
                </div>
              </TabsContent>
            </>
          ) : null}
          {legal ? (
            <TabsContent
              id="files"
              className={cn(caseTabMotion, "grid gap-10")}
            >
              {caseFile ? (
                <div>
                  <DocumentRequests
                    projectId={projectId}
                    requests={caseRequests}
                    canManage={caseCanManage}
                    hasClient={clientLinked}
                    today={today}
                  />
                </div>
              ) : null}
              <DocumentStore
                projectId={projectId}
                documents={storeDocuments.map((item) => ({
                  ...item,
                  created: dayFormat.format(item.createdAt),
                  versions: item.versions.map((version) => ({
                    ...version,
                    created: dayFormat.format(version.createdAt),
                  })),
                }))}
                defaultFolders={defaultFolders.legal}
                canEdit={
                  can(member, "changes.draft") && project.status !== "archived"
                }
                portal={context.features.portalMode !== "off"}
                used={storageUsed}
                quota={ORGANIZATION_QUOTA_BYTES}
                templates={documentTemplates}
              />
            </TabsContent>
          ) : null}
          <TabsContent id="overview" className="pt-4">
            <ProjectDashboard
              state={state}
              today={today}
              showPayments={showPayments}
              showDrafts={can(member, "drafts.view_all")}
              openDisputes={disputes.length}
              pendingClaims={claims.length}
            />
          </TabsContent>
          {offersOn ? (
            <TabsContent id="documents" className="flex flex-col gap-5 pt-5">
              {feesTogether ? (
                <>
                  <PaymentClaimsBlock
                    projectId={projectId}
                    claims={pendingClaims}
                    canResolve={canRecordPayments}
                  />
                  <CaseFees
                    projectId={projectId}
                    fees={caseFees}
                    today={today}
                    canManage={
                      canRecordPayments && project.status !== "archived"
                    }
                    portal={context.features.portalMode !== "off"}
                  />
                  {costsSection}
                </>
              ) : null}
              {/* Keyed by page, so a page link shows the skeleton instead of the old rows. */}
              <Suspense
                key={`${offersPage}-${changesPage}`}
                fallback={<ProjectDocumentsSkeleton />}
              >
                <ProjectDocuments
                  documents={documents}
                  path={path}
                  legal={legal}
                />
              </Suspense>
              {feesTogether && state.offers.length ? (
                <ProjectPaymentsSummary
                  state={state}
                  projectId={projectId}
                  canRecord={canRecordPayments}
                  today={today}
                  inbox={inbox}
                  allReceiptsHref={allReceiptsHref}
                  legal
                />
              ) : null}
            </TabsContent>
          ) : null}
          <TabsContent id="work" className="flex flex-col gap-8 pt-5">
            <ProjectWorkSummary
              state={state}
              projectId={projectId}
              canManage={canManage}
              today={today}
              handover={
                context.features.portalMode === "full" ? "portal" : "staff"
              }
            />
            <WorkPhotos
              projectId={projectId}
              photos={workPhotos}
              canEdit={can(member, "changes.draft") && active}
              portal={context.features.portalMode !== "off"}
            />
          </TabsContent>
          {showChoices ? (
            <TabsContent id="choices" className="pt-5">
              <ClientChoices
                projectId={projectId}
                choices={choices}
                canAsk={canSend && active}
                portal={context.features.portalMode === "full"}
              />
            </TabsContent>
          ) : null}
          {showTasks ? (
            <TabsContent id="tasks" className="pt-5">
              <TaskBoard
                tasks={projectTasks}
                stages={taskStages}
                people={
                  can(member, "tasks.view_all") || canAssignTasks(context)
                    ? taskPeople
                    : taskPeople.filter(
                        (person) => person.userId === context.userId,
                      )
                }
                projects={
                  active ? [{ id: project.id, name: project.name }] : []
                }
                fixedProject={{ id: project.id, name: project.name }}
                today={today}
                currentUserId={context.userId}
                canAssign={canAssignTasks(context)}
                seesEveryone={can(member, "tasks.view_all")}
                canCreate={active}
              />
            </TabsContent>
          ) : null}
          {showPayments && !feesTogether ? (
            <TabsContent id="payments" className="flex flex-col gap-5 pt-5">
              <PaymentClaimsBlock
                projectId={projectId}
                claims={pendingClaims}
                canResolve={canRecordPayments}
              />
              {legal ? (
                <>
                  <CaseFees
                    projectId={projectId}
                    fees={caseFees}
                    today={today}
                    canManage={
                      canRecordPayments && project.status !== "archived"
                    }
                    portal={context.features.portalMode !== "off"}
                  />
                  {costsSection}
                </>
              ) : (
                <ProjectPaymentsSummary
                  state={state}
                  projectId={projectId}
                  canRecord={canRecordPayments}
                  today={today}
                  inbox={inbox}
                  allReceiptsHref={allReceiptsHref}
                />
              )}
            </TabsContent>
          ) : null}
          {notesTotal ? (
            <TabsContent id="notes" className="pt-5">
              <Suspense key={notesPage} fallback={<NotesSectionSkeleton />}>
                <NotesSection
                  organizationId={context.organizationId}
                  projectId={projectId}
                  notes={notes!}
                  page={notesPage}
                  path={path}
                  currentUserId={context.userId}
                  isOwner={isOwner}
                />
              </Suspense>
            </TabsContent>
          ) : null}
        </DetailPanels>
      </DetailTabs>
    </PageShell>
  );
}

/** Both document lists with their counts, in one round; a page past the end (an old link) is read again as the last page. */
function loadProjectDocuments(
  context: TenantContext,
  projectId: string,
  offersPage: number,
  changesPage: number,
) {
  const read = (kind: "offer" | "change", page: number) =>
    listChangeOrders({
      context,
      projectId,
      documentKind: kind,
      limit: DOCUMENTS_PAGE_SIZE,
      offset: pageOffset(page, DOCUMENTS_PAGE_SIZE),
    });
  const load = (async () => {
    const [offersTotal, changesTotal, firstOffers, firstChanges] =
      await Promise.all([
        countChangeOrders({ context, projectId, documentKind: "offer" }),
        countChangeOrders({ context, projectId, documentKind: "change" }),
        read("offer", offersPage),
        read("change", changesPage),
      ]);
    const offersCurrent = Math.min(
      offersPage,
      lastPage(offersTotal, DOCUMENTS_PAGE_SIZE),
    );
    const changesCurrent = Math.min(
      changesPage,
      lastPage(changesTotal, DOCUMENTS_PAGE_SIZE),
    );
    const [offers, changes] = await Promise.all([
      offersCurrent !== offersPage ? read("offer", offersCurrent) : firstOffers,
      changesCurrent !== changesPage
        ? read("change", changesCurrent)
        : firstChanges,
    ]);
    return {
      offersTotal,
      changesTotal,
      offersCurrent,
      changesCurrent,
      offers,
      changes,
    };
  })();
  // The page may bail out (not found, no access) before the tab awaits this; don't leave a rejection unhandled.
  load.catch(() => {});
  return load;
}

async function ProjectDocuments({
  documents,
  path,
  legal = false,
}: {
  documents: ReturnType<typeof loadProjectDocuments>;
  path: string;
  legal?: boolean;
}) {
  const {
    offersTotal,
    changesTotal,
    offersCurrent,
    changesCurrent,
    offers,
    changes,
  } = await documents;
  const params = {
    tab: "documents",
    offersPage: offersCurrent > 1 ? String(offersCurrent) : undefined,
    changesPage: changesCurrent > 1 ? String(changesCurrent) : undefined,
  };
  // A law firm sees only the lists that hold something; an empty case gets one block below.
  if (legal)
    return (
      <>
        {offersTotal ? (
          <DocumentTable
            label="Предложения за хонорар"
            empty=""
            rows={offers}
            pagination={
              <ListPagination
                path={path}
                params={params}
                page={offersCurrent}
                total={offersTotal}
                pageSize={DOCUMENTS_PAGE_SIZE}
                pageParam="offersPage"
              />
            }
          />
        ) : null}
        {changesTotal ? (
          <DocumentTable
            label="Допълнения"
            empty=""
            rows={changes}
            pagination={
              <ListPagination
                path={path}
                params={params}
                page={changesCurrent}
                total={changesTotal}
                pageSize={DOCUMENTS_PAGE_SIZE}
                pageParam="changesPage"
              />
            }
          />
        ) : null}
      </>
    );
  return (
    <>
      <DocumentTable
        label={legal ? "Предложения за хонорар" : "Оферти"}
        empty={
          legal
            ? "Изпрати предложение за хонорар по това дело."
            : "Започни с оферта за този проект."
        }
        rows={offers}
        pagination={
          <ListPagination
            path={path}
            params={params}
            page={offersCurrent}
            total={offersTotal}
            pageSize={DOCUMENTS_PAGE_SIZE}
            pageParam="offersPage"
          />
        }
      />
      <DocumentTable
        label={legal ? "Допълнения" : "Промени"}
        empty={
          legal
            ? "Допълнение (нова инстанция, нова задача) се добавя след прието предложение."
            : "Промяна се появява след одобрена оферта."
        }
        rows={changes}
        pagination={
          <ListPagination
            path={path}
            params={params}
            page={changesCurrent}
            total={changesTotal}
            pageSize={DOCUMENTS_PAGE_SIZE}
            pageParam="changesPage"
          />
        }
      />
    </>
  );
}

function documentColumns(label: string): DataTableColumn[] {
  return [
    { id: "title", header: label, mobile: "primary", skeleton: "stack" },
    { id: "status", header: "Статус", skeleton: "badge" },
    { id: "total", header: "Сума", className: "text-right" },
  ];
}

function ProjectDocumentsSkeleton() {
  return (
    <>
      <DataTableSkeleton
        label="Оферти"
        columns={documentColumns("Оферти")}
        rows={3}
      />
      <DataTableSkeleton
        label="Промени"
        columns={documentColumns("Промени")}
        rows={3}
      />
    </>
  );
}

function DocumentTable({
  label,
  empty,
  rows,
  pagination,
}: {
  label: string;
  empty: string;
  pagination?: ReactNode;
  rows: Array<{
    id: string;
    sequenceNumber: number;
    documentKind: "offer" | "change";
    title: string | null;
    revisionNumber: number | null;
    total: string | null;
    currency: string | null;
    revisionStatus: ComponentProps<typeof DocumentStatusBadge>["status"];
  }>;
}) {
  if (!rows.length)
    return (
      <Card>
        <CardHeader>
          <CardTitle>{label}</CardTitle>
        </CardHeader>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {empty}
        </CardContent>
      </Card>
    );
  return (
    <DataTable
      label={label}
      columns={documentColumns(label)}
      rows={rows.map((row) => ({
        id: row.id,
        href: `/app/offers/${row.id}`,
        summary: (
          <RowSummary
            title={row.title}
            aside={`${formatAmount(row.total ?? 0)} ${currencySymbol(row.currency)}`}
            detail={`Версия ${row.revisionNumber}`}
            state={<DocumentStatusBadge status={row.revisionStatus} />}
          />
        ),
        cells: [
          <div key="title">
            <p className="font-medium">{row.title}</p>
            <p className="text-sm text-muted-foreground">
              Версия {row.revisionNumber}
            </p>
          </div>,
          <DocumentStatusBadge key="status" status={row.revisionStatus} />,
          <span key="total" className="font-semibold">
            {formatAmount(row.total ?? 0)} {currencySymbol(row.currency)}
          </span>,
        ],
      }))}
      footer={pagination}
    />
  );
}
