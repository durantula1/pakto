import type { Viewport } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  Contact,
  BookOpen,
  Bell,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  FileText,
  Euro,
  Lightbulb,
  ListChecks,
  Settings,
  Sun,
  Users,
} from "lucide-react";

import { AnalyticsIdentity } from "@/components/analytics/posthog-loader";
import { Wordmark } from "@/components/brand/wordmark";
import { AppOpenTracker } from "@/components/install/app-open-tracker";
import { InstallOffer } from "@/components/install/device";
import { PushOffer } from "@/components/push/push-offer";
import { LiveNotifications } from "@/components/workspace/live-notifications";
import {
  NewMenu,
  NewSheet,
  type NewItem,
} from "@/components/workspace/new-menu";
import { NavLink } from "@/components/workspace/nav-link";
import { managesClients, seesClients } from "@/modules/clients/access";
import { KeyboardViewport } from "@/components/workspace/keyboard-viewport";
import { NavigationProgress } from "@/components/workspace/navigation-progress";
import { DownloadTray } from "@/components/workspace/download-tray";
import {
  MobileMoreMenu,
  type MoreTile,
} from "@/components/workspace/mobile-more-menu";
import { UnreadBadge } from "@/components/workspace/unread-badge";
import { UserMenu } from "@/components/workspace/user-menu";
import { ActionNotice } from "@/components/workspace/action-notice";
import { AppBreadcrumb } from "@/components/workspace/app-breadcrumb";
import { SidebarToggle } from "@/components/workspace/sidebar-toggle";
import {
  SIDEBAR_COOKIE,
  WORKSPACE_SHELL_ID,
} from "@/components/workspace/sidebar-state";
import {
  ConsentBanner,
  DeletionPendingBanner,
} from "@/components/settings/account-dialogs";
import { can, roleLabel } from "@/lib/authz/permissions";
import {
  getOptionalTenantContext,
  getSessionUserId,
} from "@/lib/authz/tenant-context";
import { accountDeletionDate } from "@/lib/legal";
import { getAccountSummary } from "@/modules/account/queries";
import { isPlatformAdmin } from "@/modules/platform-admin/access";
import {
  countUnreadNotifications,
  recentNotifications,
} from "@/modules/notifications/queries";
import {
  CommandPalette,
  type PaletteLink,
} from "@/components/workspace/command-palette";
import {
  NotificationBell,
  NotificationBellFallback,
} from "@/components/notifications/notification-bell";
import { dateOnly } from "@/lib/dates";
import { WHATS_NEW_VERSION } from "@/lib/whats-new";
import { WhatsNewDialog } from "@/components/workspace/whats-new-dialog";
import { SurveyDialog } from "@/components/survey/survey-dialog";
import { surveyIsDue } from "@/modules/survey/queries";
import { vapidKeys } from "@/modules/push/keys";
import { pathLabelsFor, termsFor } from "@/lib/terms";
import { TermsProvider } from "@/components/workspace/terms-provider";
import {
  countRequestNews,
  unseenReleases,
} from "@/modules/feature-requests/queries";

const deletionDateFormat = dateOnly;

/**
 * Installed on an iPhone the app is drawn to the very edge of the screen, whose corners are round. `cover` is what
 * makes env(safe-area-inset-*) report that edge, so the bars keep their buttons away from it.
 */
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#f1f0eb",
};

type SidebarLink = {
  href: string;
  label: string;
  icon: React.ReactNode;
  also?: string[];
};

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The account row needs only the user id from the session, so it is read alongside the membership.
  const userId = await getSessionUserId();
  const [context, account, cookieStore, admin] = await Promise.all([
    getOptionalTenantContext(),
    userId ? getAccountSummary(userId) : null,
    cookies(),
    isPlatformAdmin(),
  ]);
  if (!context) redirect("/onboarding");
  // New owners and new team members see the welcome screens once, wherever they enter the app.
  if (account && !account.welcomeSeen) redirect("/welcome");
  // Streamed into the badge so the shell never waits on it. The layout re-renders on the realtime
  // refresh LiveNotifications triggers (via /api/live) for each new notification, which is what keeps the badge live.
  const unread = countUnreadNotifications(
    context.organizationId,
    context.userId,
  );
  const unreadBadge = (
    <Suspense fallback={null}>
      <UnreadBadge count={unread} />
    </Suspense>
  );
  const requestNews = (
    <Suspense fallback={null}>
      <UnreadBadge count={countRequestNews(context)} />
    </Suspense>
  );
  // Released features the user has not seen yet; an empty list keeps "what's new" closed.
  const [releases, surveyDue] = account?.welcomeSeen
    ? await Promise.all([
        unseenReleases(context),
        // Someone who is leaving is not asked.
        !account.deletionRequestedAt && surveyIsDue(context.userId),
      ])
    : [[], false];
  const survey = surveyDue ? (
    <SurveyDialog legal={context.features.vertical === "legal"} />
  ) : null;
  const sidebarCollapsed =
    cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed";
  const pendingDeletion = account?.deletionRequestedAt ?? null;
  const userMenu = {
    name: account?.displayName ?? "Профил",
    email: account?.email ?? "",
    roleLabel: roleLabel(context, context.features.vertical === "legal"),
    organizationName: context.organizationName,
    owner: context.role === "owner",
    admin,
    companyLabel: context.features.vertical === "legal" ? "Кантора" : "Фирма",
  };
  const terms = termsFor(context.features.vertical);
  const offers = context.features.offers;
  const calendar = context.features.calendar;
  const lawFirm = context.features.vertical === "legal";
  const clients = seesClients(context);
  const finance = can(context, "finance.view") && context.features.finance;
  // A law firm reaches payments from "Хонорари" (proposals and payments are two views of it).
  const financeInMenu = finance && !lawFirm;
  // Modules the company switched off disappear from every menu (Settings → Company → Modules).
  const tasks = context.features.tasks;
  const catalog = context.features.catalog;
  const owner = context.role === "owner";
  // Everything the member can create, in the order it is used: the phone's "+" and the sidebar's "Ново".
  const createsProjects = can(context, "projects.create");
  const makesOffers = offers && can(context, "offers.edit");
  const newItems: NewItem[] = [
    ...(lawFirm && calendar
      ? ([
          {
            kind: "deadline",
            href: "/app/calendar?new=deadline",
            label: "Срок",
          },
          {
            kind: "courtMessage",
            href: "/app/court-message",
            label: "Съобщение от съда",
          },
          {
            kind: "hearing",
            href: "/app/calendar?new=hearing",
            label: "Заседание",
          },
        ] as const)
      : []),
    ...(makesOffers
      ? [
          {
            kind: "offer" as const,
            href: "/app/offers/new",
            label: terms.offer,
          },
        ]
      : []),
    ...(offers && !makesOffers && can(context, "changes.draft")
      ? [
          {
            kind: "change" as const,
            href: "/app/offers/changes/new",
            label: `${terms.change} по оферта`,
          },
        ]
      : []),
    ...(tasks
      ? [{ kind: "task" as const, href: "/app/tasks?new=1", label: "Задача" }]
      : []),
    ...(createsProjects
      ? [
          {
            kind: "project" as const,
            href: "/app/projects?new=1",
            label: terms.project,
          },
        ]
      : []),
    ...(createsProjects && lawFirm
      ? [
          {
            kind: "matter" as const,
            href: "/app/projects?new=outside",
            label: "Казус извън съда",
          },
        ]
      : []),
    ...(managesClients(context)
      ? [
          {
            kind: "client" as const,
            href: "/app/clients?new=1",
            label: "Клиент",
          },
        ]
      : []),
    ...(calendar
      ? [
          {
            kind: "meeting" as const,
            href: "/app/calendar?new=meeting",
            label: "Среща",
          },
        ]
      : []),
  ];
  const daily: SidebarLink[] = [
    {
      href: "/app",
      label: "Днес",
      icon: <Sun className="size-4" />,
    },
    {
      href: "/app/projects",
      label: terms.projects,
      icon: <FolderKanban className="size-4" />,
    },
    ...(tasks
      ? [
          {
            href: "/app/tasks",
            label: "Задачи",
            icon: <CheckSquare className="size-4" />,
          },
        ]
      : []),
    ...(calendar
      ? [
          {
            href: "/app/calendar",
            label: "Календар",
            icon: <CalendarDays className="size-4" />,
          },
        ]
      : []),
    ...(offers
      ? [
          {
            href: "/app/offers",
            label: terms.offers,
            icon: <FileText className="size-4" />,
          },
        ]
      : []),
    ...(clients
      ? [
          {
            href: "/app/clients",
            label: "Клиенти",
            icon: <Contact className="size-4" />,
          },
        ]
      : []),
    // A law firm's dates are hearings and deadlines; only the others work with stages.
    ...(lawFirm
      ? []
      : [
          {
            href: "/app/work",
            label: "Етапи",
            icon: <ListChecks className="size-4" />,
          },
        ]),
    ...(finance
      ? [
          lawFirm
            ? {
                href: "/app/fees",
                label: "Хонорари",
                icon: <Euro className="size-4" />,
                also: ["/app/finance"],
              }
            : {
                href: "/app/finance",
                label: "Плащания",
                icon: <Euro className="size-4" />,
              },
        ]
      : []),
  ];
  // Opened once in a while, so they stay below the daily work and quieter.
  const company: SidebarLink[] = [
    ...(catalog
      ? [
          {
            href: "/app/catalog",
            label: "Каталог",
            icon: <BookOpen className="size-4" />,
          },
        ]
      : []),
    ...(owner
      ? [
          {
            href: "/app/team",
            label: "Екип",
            icon: <Users className="size-4" />,
          },
        ]
      : []),
    {
      href: "/app/settings",
      label: "Настройки",
      icon: <Settings className="size-4" />,
    },
    // Админ (only for PLATFORM_ADMIN_EMAILS), Как работи and Връзка с нас live in the profile menu
    // at the bottom, so the sidebar fits a laptop screen without scrolling.
  ];
  // The phone's bottom bar follows the work: offers for who makes them, tasks for who does the job.
  const barSection: MoreTile["icon"] | null = lawFirm
    ? calendar
      ? "calendar"
      : clients
        ? "clients"
        : null
    : makesOffers
      ? "offers"
      : tasks
        ? "tasks"
        : offers
          ? "offers"
          : calendar
            ? "calendar"
            : null;
  const sections: MoreTile[] = [
    ...(tasks
      ? [{ icon: "tasks" as const, href: "/app/tasks", label: "Задачи" }]
      : []),
    ...(offers
      ? [{ icon: "offers" as const, href: "/app/offers", label: terms.offers }]
      : []),
    ...(calendar
      ? [
          {
            icon: "calendar" as const,
            href: "/app/calendar",
            label: "Календар",
          },
        ]
      : []),
    ...(clients
      ? [{ icon: "clients" as const, href: "/app/clients", label: "Клиенти" }]
      : []),
    ...(finance
      ? [
          {
            icon: "finance" as const,
            href: lawFirm ? "/app/fees" : "/app/finance",
            label: lawFirm ? "Хонорари" : "Плащания",
          },
        ]
      : []),
    ...(lawFirm
      ? []
      : [{ icon: "stages" as const, href: "/app/work", label: "Етапи" }]),
    ...(catalog
      ? [{ icon: "catalog" as const, href: "/app/catalog", label: "Каталог" }]
      : []),
    ...(owner
      ? [{ icon: "team" as const, href: "/app/team", label: "Екип" }]
      : []),
  ];
  const inBar = sections.find((item) => item.icon === barSection);
  const barIcons: Partial<Record<MoreTile["icon"], React.ReactNode>> = {
    offers: <FileText className="size-5" />,
    tasks: <CheckSquare className="size-5" />,
    calendar: <CalendarDays className="size-5" />,
    clients: <Contact className="size-5" />,
  };
  const palettePages: PaletteLink[] = [
    { href: "/app", label: "Днес", icon: "dashboard" },
    { href: "/app/projects", label: terms.projects, icon: "projects" },
    ...(calendar
      ? [
          {
            href: "/app/calendar",
            label: "Календар",
            icon: "calendar" as const,
          },
        ]
      : []),
    ...(tasks
      ? [{ href: "/app/tasks", label: "Задачи", icon: "tasks" as const }]
      : []),
    ...(clients
      ? [{ href: "/app/clients", label: "Клиенти", icon: "clients" as const }]
      : []),
    ...(lawFirm
      ? []
      : [{ href: "/app/work", label: "Етапи", icon: "stages" as const }]),
    ...(offers
      ? [{ href: "/app/offers", label: terms.offers, icon: "offers" as const }]
      : []),
    ...(lawFirm && finance
      ? [{ href: "/app/fees", label: "Хонорари", icon: "finance" as const }]
      : []),
    { href: "/app/notifications", label: "Известия", icon: "notifications" },
    ...(finance
      ? [
          {
            href: "/app/finance",
            label: financeInMenu ? "Плащания" : "Получени плащания",
            icon: "finance" as const,
          },
        ]
      : []),
    ...(catalog
      ? [{ href: "/app/catalog", label: "Каталог", icon: "catalog" as const }]
      : []),
    ...(owner
      ? [{ href: "/app/team", label: "Екип", icon: "team" as const }]
      : []),
    { href: "/app/settings", label: "Настройки", icon: "settings" },
    { href: "/app/requests", label: "Заявки за функции", icon: "requests" },
    {
      href: "/app/guide",
      label: lawFirm ? "Как работи Pakto" : "Как работи",
      icon: "guide",
    },
    ...(admin
      ? [{ href: "/app/admin", label: "Админ", icon: "admin" as const }]
      : []),
    { href: "/contact?from=/app", label: "Връзка с нас", icon: "support" },
  ];
  const paletteActions: PaletteLink[] = [
    ...(createsProjects
      ? [
          {
            href: "/app/projects?new=1",
            label: terms.newProject,
            icon: "projects" as const,
            command: "new-project" as const,
          },
        ]
      : []),
    ...(createsProjects && lawFirm
      ? [
          {
            href: "/app/projects?new=outside",
            label: "Нов казус извън съда",
            icon: "projects" as const,
          },
        ]
      : []),
    ...(lawFirm && calendar
      ? [
          {
            href: "/app/calendar?new=hearing",
            label: "Ново заседание",
            icon: "calendar" as const,
          },
          {
            href: "/app/calendar?new=deadline",
            label: "Нов срок",
            icon: "calendar" as const,
          },
        ]
      : []),
    ...(makesOffers
      ? [
          {
            href: "/app/offers/new",
            label: terms.newOffer,
            icon: "offers" as const,
          },
        ]
      : []),
    ...(offers && can(context, "changes.draft")
      ? [
          {
            href: "/app/offers/changes/new",
            label: terms.newChange,
            icon: "offers" as const,
          },
        ]
      : []),
  ];
  const recent = recentNotifications(context);
  return (
    <TermsProvider vertical={context.features.vertical}>
      <div
        id={WORKSPACE_SHELL_ID}
        // PostHog session recordings mask every text inside (client names, amounts, addresses).
        data-ph-mask=""
        data-vertical={context.features.vertical}
        data-ink={sidebarCollapsed ? "collapsed" : "expanded"}
        className="group/shell min-h-dvh bg-background transition-[padding] duration-200 motion-reduce:transition-none lg:pl-[16.875rem] lg:data-[sidebar=collapsed]:pl-[5.125rem]"
      >
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <KeyboardViewport />
        <LiveNotifications />
        <InstallOffer />
        <AppOpenTracker
          account={`${context.organizationId}:${context.userId}`}
        />
        {lawFirm ? (
          <PushOffer
            userId={context.userId}
            publicKey={vapidKeys().publicKey}
          />
        ) : null}
        <AnalyticsIdentity
          organizationId={context.organizationId}
          vertical={context.features.vertical}
        />
        <Suspense fallback={null}>
          <ActionNotice />
        </Suspense>
        <aside className="hidden flex-col overflow-x-hidden border-r border-ink bg-paper text-foreground transition-[width] duration-200 motion-reduce:transition-none lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-[16.875rem] lg:overflow-y-auto lg:group-data-[sidebar=collapsed]/shell:w-[5.125rem]">
          <Link
            href="/app"
            aria-label="Pakto, Днес"
            className="flex h-[3.75rem] shrink-0 items-center border-b border-ink px-5 lg:group-data-[sidebar=collapsed]/shell:justify-center lg:group-data-[sidebar=collapsed]/shell:px-0"
          >
            <Image
              src="/pakto-logo.svg"
              alt=""
              width={73}
              height={24}
              loading="eager"
              className="h-6 w-auto lg:group-data-[sidebar=collapsed]/shell:hidden"
            />
            <Image
              src="/pakto-mark.svg"
              alt=""
              width={32}
              height={32}
              loading="eager"
              className="hidden size-8 lg:group-data-[sidebar=collapsed]/shell:block"
            />
          </Link>
          <div
            title={context.organizationName}
            className="border-b border-ink px-5 py-4 lg:group-data-[sidebar=collapsed]/shell:sr-only"
          >
            <p className="line-clamp-2 text-sm leading-tight font-bold">
              {context.organizationName}
            </p>
            <p className="mt-1 truncate font-mono text-2xs text-muted-foreground">
              {roleLabel(context, context.features.vertical === "legal")}
            </p>
          </div>
          <nav
            aria-label="Основна навигация"
            className="flex flex-col gap-3 py-3"
          >
            <div className="px-3 pb-1">
              <NewMenu items={newItems} />
            </div>
            <div className="flex flex-col">
              {daily.map((link) => (
                <NavLink key={link.href} {...link} />
              ))}
            </div>
            <div className="flex flex-col border-t pt-3">
              {company.map((link) => (
                <NavLink key={link.href} {...link} quiet />
              ))}
            </div>
          </nav>
          <Link
            href="/app/requests"
            className="mt-auto flex items-center gap-2 px-5 py-3 text-sm text-muted-foreground hover:text-foreground lg:group-data-[sidebar=collapsed]/shell:hidden"
          >
            <span className="relative inline-flex">
              <Lightbulb className="size-4" />
              {requestNews}
            </span>
            Липсва ти нещо?
          </Link>
          {/* The collapsed sidebar has no room for the line, only for its icon. */}
          <div className="mt-auto mb-3 hidden lg:group-data-[sidebar=collapsed]/shell:block">
            <NavLink
              href="/app/requests"
              label="Заяви функция"
              icon={<Lightbulb className="size-4" />}
              badge={requestNews}
            />
          </div>
          <div className="border-t border-ink p-3">
            <UserMenu variant="sidebar" {...userMenu} />
          </div>
        </aside>
        <section className="min-w-0 pr-[env(safe-area-inset-right)] pb-[calc(var(--mobile-bar)+1rem)] pl-[env(safe-area-inset-left)] lg:pb-0">
          <header className="sticky top-0 z-30 flex h-[calc(3.75rem+env(safe-area-inset-top))] items-center justify-between gap-3 border-b border-ink bg-background/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-6 lg:px-7">
            <Wordmark href="/app" className="lg:hidden" />
            <div className="hidden min-w-0 items-center gap-3 lg:flex">
              <SidebarToggle />
              <span aria-hidden="true" className="h-5 w-px bg-border" />
              <AppBreadcrumb
                organizationName={context.organizationName}
                overrides={pathLabelsFor(context.features.vertical)}
              />
            </div>
            <div className="flex items-center gap-2">
              <CommandPalette
                pages={palettePages}
                actions={paletteActions}
                searchHint={lawFirm ? "дело, клиент" : undefined}
              />
              <Suspense fallback={<NotificationBellFallback />}>
                <NotificationBell items={recent} unread={unread} />
              </Suspense>
              <div className="lg:hidden">
                <UserMenu variant="header" {...userMenu} />
              </div>
            </div>
          </header>
          {/* Collapsing gives the content the room the sidebar frees, not just a left shift. */}
          <main className="max-w-content px-4 pt-6 pb-8 transition-[max-width] duration-200 motion-reduce:transition-none sm:px-6 lg:px-7 lg:pt-8 lg:group-data-[sidebar=collapsed]/shell:max-w-[93.5rem]">
            {pendingDeletion ? (
              <div className="mb-6">
                <DeletionPendingBanner
                  deleteOn={deletionDateFormat.format(
                    accountDeletionDate(pendingDeletion),
                  )}
                  companyName={
                    account?.closureRequested ? context.organizationName : null
                  }
                />
              </div>
            ) : null}
            {account?.consentMissing ? (
              <div className="mb-6">
                <ConsentBanner />
              </div>
            ) : null}
            {account?.welcomeSeen &&
            (account.whatsNewSeen !== WHATS_NEW_VERSION || releases.length) ? (
              <WhatsNewDialog
                owner={owner}
                features={{
                  ...context.features,
                  costs: can(context, "finance.view"),
                  sends: can(context, "documents.send"),
                }}
                seenVersion={account.whatsNewSeen}
                releases={releases}
                next={survey}
              />
            ) : (
              survey
            )}
            {children}
          </main>
          <DownloadTray aboveMobileNav />
          <nav
            data-mobile-bar=""
            aria-label="Долна лента"
            className="fixed inset-x-0 bottom-0 z-40 grid h-(--mobile-bar) grid-cols-5 items-start gap-1 border-t border-ink bg-paper pt-2 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] text-foreground lg:hidden"
          >
            <NavLink
              href="/app"
              label="Днес"
              icon={<Sun className="size-5" />}
              variant="tab"
            />
            <NavLink
              href="/app/projects"
              label={terms.projects}
              icon={<FolderKanban className="size-5" />}
              variant="tab"
            />
            <NewSheet items={newItems} />
            {inBar ? (
              <NavLink
                href={inBar.href}
                label={inBar.label}
                icon={barIcons[inBar.icon]}
                variant="tab"
              />
            ) : (
              // Every module off: the bell's page keeps the bar whole.
              <NavLink
                href="/app/notifications"
                label="Известия"
                icon={<Bell className="size-5" />}
                badge={unreadBadge}
                variant="tab"
              />
            )}
            <MobileMoreMenu
              tiles={sections.filter((item) => item !== inBar)}
              admin={admin}
            />
          </nav>
        </section>
      </div>
    </TermsProvider>
  );
}
