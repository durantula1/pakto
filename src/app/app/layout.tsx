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
  LayoutDashboard,
  Settings,
  Users,
} from "lucide-react";

import { AnalyticsIdentity } from "@/components/analytics/posthog-loader";
import { Wordmark } from "@/components/brand/wordmark";
import { LiveNotifications } from "@/components/workspace/live-notifications";
import { QuickCreateLink } from "@/components/workspace/quick-create-link";
import { NavLink } from "@/components/workspace/nav-link";
import { seesClients } from "@/modules/clients/access";
import { NavigationProgress } from "@/components/workspace/navigation-progress";
import { DownloadTray } from "@/components/workspace/download-tray";
import { MobileMoreMenu } from "@/components/workspace/mobile-more-menu";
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
import { pathLabelsFor, termsFor } from "@/lib/terms";
import { TermsProvider } from "@/components/workspace/terms-provider";
import { NewRequestDialog } from "@/components/feature-requests/new-request-dialog";
import {
  countRequestNews,
  unseenReleases,
} from "@/modules/feature-requests/queries";

const deletionDateFormat = dateOnly;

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
  // Without offers the "+" opens a new project (case) instead.
  const quickCreate =
    offers && can(context, "offers.edit")
      ? { href: "/app/offers/new", label: terms.newOffer }
      : offers && can(context, "changes.draft")
        ? { href: "/app/offers/changes/new", label: terms.newChange }
        : can(context, "projects.create")
          ? { href: "/app/projects?new=1", label: terms.newProject }
          : null;
  // A law firm adds hearings and deadlines more often than cases, so its "+" offers all three.
  const lawFirm = context.features.vertical === "legal";
  const quickCreateItems = [
    ...(quickCreate ? [quickCreate] : []),
    ...(lawFirm && calendar
      ? [
          { href: "/app/calendar?new=hearing", label: "Ново заседание" },
          { href: "/app/calendar?new=deadline", label: "Нов срок" },
        ]
      : []),
  ];
  const clients = seesClients(context);
  const finance = can(context, "finance.view") && context.features.finance;
  // A law firm reaches payments from "Хонорари" (proposals and payments are two views of it).
  const financeInMenu = finance && !lawFirm;
  // Modules the company switched off disappear from every menu (Settings → Company → Modules).
  const tasks = context.features.tasks;
  const catalog = context.features.catalog;
  const owner = context.role === "owner";
  const groups: {
    label: string;
    links: {
      href: string;
      label: string;
      icon: React.ReactNode;
      badge?: React.ReactNode;
      also?: string[];
    }[];
  }[] = [
    {
      label: "Работа",
      links: [
        {
          href: "/app",
          label: "Работен преглед",
          icon: <LayoutDashboard className="size-4" />,
        },
        {
          href: "/app/projects",
          label: terms.projects,
          icon: <FolderKanban className="size-4" />,
        },
        ...(calendar
          ? [
              {
                href: "/app/calendar",
                label: "Календар",
                icon: <CalendarDays className="size-4" />,
              },
            ]
          : []),
        ...(tasks
          ? [
              {
                href: "/app/tasks",
                label: "Задачи",
                icon: <CheckSquare className="size-4" />,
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
        ...(offers
          ? [
              {
                href: "/app/offers",
                label: terms.offers,
                icon: <FileText className="size-4" />,
              },
            ]
          : []),
        ...(lawFirm && finance
          ? [
              {
                href: "/app/fees",
                label: "Хонорари",
                icon: <Euro className="size-4" />,
                also: ["/app/finance"],
              },
            ]
          : []),
      ],
    },
    ...(financeInMenu
      ? [
          {
            label: "Финанси",
            links: [
              {
                href: "/app/finance",
                label: "Плащания",
                icon: <Euro className="size-4" />,
              },
            ],
          },
        ]
      : []),
    {
      label: lawFirm ? "Кантора" : "Фирма",
      links: [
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
      ],
    },
    // Админ (only for PLATFORM_ADMIN_EMAILS), Как работи and Връзка с нас live in the profile menu
    // at the bottom, so the sidebar fits a laptop screen without scrolling.
  ];
  const palettePages: PaletteLink[] = [
    { href: "/app", label: "Работен преглед", icon: "dashboard" },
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
    ...(can(context, "projects.create")
      ? [
          {
            href: "/app/projects?new=1",
            label: terms.newProject,
            icon: "projects" as const,
            command: "new-project" as const,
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
    ...(offers && can(context, "offers.edit")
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
        data-ink={sidebarCollapsed ? "collapsed" : "expanded"}
        className="group/shell min-h-dvh bg-background transition-[padding] duration-200 motion-reduce:transition-none lg:pl-[16.875rem] lg:data-[sidebar=collapsed]:pl-[5.125rem]"
      >
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <LiveNotifications />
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
            aria-label="Pakto, работен преглед"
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
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col">
                <span className="px-5 pb-1.5 font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase lg:group-data-[sidebar=collapsed]/shell:sr-only">
                  {group.label}
                </span>
                {group.links.map((link) => (
                  <NavLink
                    key={link.href}
                    href={link.href}
                    label={link.label}
                    icon={link.icon}
                    badge={link.badge}
                    also={link.also}
                  />
                ))}
              </div>
            ))}
          </nav>
          <div className="mx-3 mt-auto mb-3 border border-blue bg-blue-tint p-3.5 lg:group-data-[sidebar=collapsed]/shell:hidden">
            <p className="text-sm font-bold">Липсва ти нещо в Pakto?</p>
            <p className="mt-1 mb-2.5 text-xs leading-snug text-muted-foreground">
              Опиши го. Одобрените идеи пускаме до месец и ти пишем, когато са
              готови.
            </p>
            <NewRequestDialog trigger="box" />
            <Link
              href="/app/requests"
              className="mt-2.5 flex items-center gap-2 text-xs font-medium text-blue underline-offset-4 hover:underline"
            >
              <span className="relative inline-flex">
                <Lightbulb className="size-4" />
                {requestNews}
              </span>
              Твоите заявки
            </Link>
          </div>
          {/* The collapsed sidebar has no room for the box, only for its icon. */}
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
        <section className="min-w-0 pb-24 lg:pb-0">
          <header className="sticky top-0 z-30 flex h-[3.75rem] items-center justify-between gap-3 border-b border-ink bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-7">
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
          <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center gap-1 border-t border-ink bg-paper px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 text-foreground lg:hidden">
            <NavLink
              href="/app/projects"
              label={terms.projects}
              icon={<FolderKanban className="size-5" />}
              variant="tab"
            />
            {offers ? (
              <NavLink
                href="/app/offers"
                label={terms.offers}
                icon={<FileText className="size-5" />}
                variant="tab"
              />
            ) : calendar ? (
              <NavLink
                href="/app/calendar"
                label="Календар"
                icon={<CalendarDays className="size-5" />}
                variant="tab"
              />
            ) : (
              <span />
            )}
            <QuickCreateLink items={quickCreateItems} />
            {/* The bell in the header already opens notifications; members who see clients get them here instead. */}
            {clients ? (
              <NavLink
                href="/app/clients"
                label="Клиенти"
                icon={<Contact className="size-5" />}
                variant="tab"
              />
            ) : (
              <NavLink
                href="/app/notifications"
                label="Известия"
                icon={<Bell className="size-5" />}
                badge={unreadBadge}
                variant="tab"
              />
            )}
            <MobileMoreMenu
              owner={owner}
              finance={financeInMenu}
              tasks={tasks}
              catalog={catalog}
              admin={admin}
              calendar={calendar && offers}
              fees={lawFirm && finance}
              legal={lawFirm}
            />
          </nav>
        </section>
      </div>
    </TermsProvider>
  );
}
