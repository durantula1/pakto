# Карта на кода

Започни оттук: „екран или функция → файлове“. Само пътища и по една фраза, без код. При добавяне или преместване на функционалност обнови този файл в същия PR. Пътищата се проверяват със `node scripts/check-map.mjs`.

Правило за имена: `src/app/…` са само маршрути (тънки); логиката е в `src/modules/<домейн>/` (`queries.ts` четене, `actions.ts` Server Actions), UI в `src/components/<домейн>/`. Делата на адвокатите са „проекти“ (същата таблица и маршрути `/app/projects`).

## Публичен сайт

- `src/app/page.tsx` — начална страница; съдържанието е в `src/components/marketing/landing.tsx` (Server Component), стиловете в `src/app/home.css`
- Хирото на началната и на /advokati: `src/components/marketing/scroll-story.ts` (общият двигател: сцени при скрол, пътуващият син блок, картината от плочки; без библиотека), `src/components/marketing/hero-story.tsx` (началната: петте сфери и текстовете), `src/components/marketing/law-story.tsx` (адвокати: срокът и везните), стилове в `src/app/story.css`
- `src/components/marketing/spoken-deals.tsx` — „Устните уговорки ти струват пари.“ (без и с Pakto); `src/components/marketing/trades.tsx` — „Каквото и да работиш“: деветте дейности, какво още иска клиентът и на каква цена; `src/components/marketing/law-calendar.tsx` — „Pakto брои дните вместо Вас.“ на /advokati (калкулаторът е `src/lib/legal-deadlines.ts`); `src/components/marketing/safe.tsx` — 3D сейфът при сигурността на началната и /advokati (само CSS, `src/app/safe.css`); `src/components/marketing/mobile-menu.tsx` — менюто на телефон; `landing-islands.tsx` — останалите интерактивни части (таблица с проекти, ключ за портала, нови цени)
- `src/components/marketing/process-sides.tsx` — „Как работи“: фирмата на хартия, клиентът на синьо (само HTML и CSS)
- `src/components/marketing/pricing.tsx` — ценоразпис на началната и /advokati
- `src/components/marketing/process-video.tsx` — видеата (от 20.12 не са на началната, пазят се за реклами и други страници); `ticker.tsx` — лента
- `src/components/marketing/platform-demos/` — миниатюри на продукта в началната (offer, portal, finance, …)
- `src/components/marketing/site-chrome.tsx` — хедър/футър на публичните страници; `cookie-consent.tsx`, `mobile-cta-bar.tsx`
- `src/components/marketing/law-folder.tsx` — всички функции на /advokati по теми (`/advokati/funkcii` води там); списъкът е в `src/components/marketing/law-features.ts` (нов ред с всяка нова функция за кантори)
- `src/app/advokati/kalkulator-srok|kalkulator-lihva/page.tsx` — безплатните калкулатори; `src/components/marketing/tools/`, черновата до профила `src/lib/deadline-draft.ts`
- `src/app/advokati/page.tsx` — страница за адвокати; секции `legal-problems.tsx`, `legal-signup-link.tsx` (в `components/marketing/`)
- „Изтеглете Pakto на телефона си“ (/advokati), „Pakto и на телефона ти“ (начална, `src/components/marketing/phone-app.tsx`) и „Pakto на телефона“ (/app/guide#telefon): `src/components/install/` (`steps.ts` текстовете и секундите на стъпките, `install-guide.tsx` клипчето и списъкът, `install-section.tsx` в приложението, `device.ts` инсталиран ли е и бутонът на Chrome), `src/components/marketing/law-phone.tsx`; кой го отваря от иконата: `src/components/install/app-open-tracker.tsx`, `src/modules/app-opens/actions.ts`, таблица `app_opens`, колона „На телефона“ в /app/admin; клипчетата са `video/src/InstallClip.tsx`; иконите и цветовете на инсталираното приложение са в `public/manifest.webmanifest`
- `src/app/faq/page.tsx` — FAQ; текстовете в `src/components/marketing/faq-content.ts`, `faq.tsx`, `faq-item.tsx`
- `src/app/(legal)/terms|privacy/page.tsx` — условия и поверителност (`legal-document.tsx`)
- `src/app/contact/page.tsx` — контакт; `src/app/robots.ts`, `sitemap.ts`, `src/lib/seo/site.ts` — SEO
- `src/app/globals.css`, `src/app/site.css` — токени на „Ясно“ и общите стилове на сайта; `src/app/home.css` — само за началната
- `src/lib/analytics/`, `src/components/marketing/attribution-capture.tsx` — източник на регистрация, Google Ads
- PostHog (EU): `src/lib/analytics/posthog.ts` (ключ, кои страници), `src/lib/analytics/posthog-client.ts` (браузър: след „Приемам“, маскиране), `src/lib/analytics/posthog-server.ts` (сървърни събития: фирма/проект/оферта и портала без лични данни), `src/app/lumen/[...path]/route.ts` (препраща браузърните заявки към PostHog), `src/components/analytics/posthog-loader.tsx`

## Вход, регистрация, права

- `src/app/(auth)/sign-in|sign-up|forgot-password|update-password/page.tsx`, `src/modules/auth/actions.ts`; текстът до формата: `src/components/onboarding/signup-profile.tsx`
- `src/lib/auth/server.ts` — Better Auth (персонал); `src/proxy.ts` — проверка на бисквитката за /app
- Втори код при вход: `src/modules/account/second-code-actions.ts`, `src/components/settings/second-code-dialog.tsx`, `secondCodeAction` в `src/modules/auth/actions.ts`
- `src/lib/authz/tenant-context.ts` — организация/роля на викащия; `permissions.ts` (`can`), `project-access.ts`, `page-access.ts`, `vertical.ts` (фирма vs кантора)
- `src/app/onboarding/page.tsx`, `src/components/onboarding/` — първоначална настройка (вкл. тип „Адвокатска кантора“); `src/app/welcome/page.tsx` — приветствени слайдове
- `src/app/join/[token]/page.tsx` — приемане на покана; `src/modules/team/`, `src/app/app/team/`, `src/components/team/` — екип и достъп
- `src/modules/account/` — изтриване/експорт на акаунт (`purge.ts`); `src/app/api/account/export`, `api/organization/export`

## Приложение /app (персонал)

- Оформление/навигация: `src/app/app/layout.tsx`, `src/components/workspace/` (shell, data-table, филтри, команден панел, `user-menu.tsx`, `mobile-more-menu.tsx` „Още“ на телефон, `src/components/workspace/keyboard-viewport.tsx` клавиатурата на телефон: панели, диалози и полето на фокус, `detail-tabs.tsx` раздели на проект/дело, `src/components/workspace/row-summary.tsx` ред в списък на телефон)
- Начален екран: `src/app/app/(overview)/` (`dashboard-content.tsx`; `legal-dashboard.tsx` за адвокати), `src/components/dashboard/today-list.tsx`, `src/modules/dashboard/queries.ts`, `src/modules/dashboard/today.ts` (какво чака екипа); „Напомни“ до клиента в „Днес“ на адвокатите `src/components/dashboard/remind-client.tsx`
- Проекти: `src/app/app/projects/` (списък, `new`, `import`, `[projectId]`), `src/modules/projects/`, `src/components/projects/`
- Оферти и промени: `src/app/app/offers/` (`new`, `changes/new`, `[changeOrderId]`, `edit`), `src/modules/change-orders/` (pricing, revision-diff, reminders), `src/components/change-orders/`; PDF в `src/modules/pdf/` и `src/app/api/changes/[changeOrderId]/pdf`
- Снимки от работата (фирми): `src/components/documents/work-photos.tsx`, `photo-grid.tsx`; файлове в папка `PHOTO_FOLDER` (`src/modules/documents/config.ts`), в портала и в дневното писмо
- „+“ на телефон и „Ново“ на компютър: `src/components/workspace/new-menu.tsx`; какво предлага решава `src/app/app/layout.tsx`
- Етапи: `src/app/app/work/`, `src/modules/work/`, `src/components/work/`; приемане на етап `src/modules/projects/stage-acceptance.ts`
- Финанси: `src/app/app/finance/` (получени; `src/app/app/finance/expected/` „Кой ти дължи“), `src/modules/finance/queries.ts`, `src/modules/finance/receivables.ts` (неплатени вноски), напомняне за вноска или хонорар `src/modules/finance/payment-reminders.ts` + `src/components/finance/remind-payment.tsx`, Excel `src/app/api/finance/export/route.ts` (`writeXlsx` в `src/lib/spreadsheet.ts`), `src/modules/projects/payment-inbox.ts`
- Задачи: `src/app/app/tasks/`, `src/modules/tasks/`, `src/components/tasks/` (`src/components/tasks/my-day.tsx` на телефон, `task-board.tsx` на компютър)
- Каталог: `src/app/app/catalog/`, `src/modules/catalog/`, `src/components/catalog/`
- Цена на покупка и „по-малка печалба“ при поскъпнал материал: `src/modules/catalog/costs.ts` (връзка ред→материал в `line_item_costs`, активни оферти, известие), „Нови цени от доставчика“ в `src/modules/catalog/actions.ts` + `catalog-manager.tsx`, блок в „Днес“ `src/components/catalog/cost-alerts-card.tsx`, лента в офертата `src/components/catalog/cost-alert.tsx`; пример на началната: `PriceRise` в `src/components/marketing/landing-islands.tsx`
- Клиенти: `src/app/app/clients/` (вкл. `duplicates`), `src/modules/clients/`, `src/components/clients/`; за кантори регистърът е `src/app/app/clients/client-register.tsx` + `src/modules/clients/register.ts` (активни дела, неплатени хонорари, последна активност), физическо/юридическо лице `src/modules/clients/kind.ts`
- Въпроси/заявки от клиенти: `src/app/app/requests/`, `src/modules/messages/`; бележки `src/modules/notes/`; избори на клиента `src/modules/client-choices/`
- Известия: `src/app/app/notifications/`, `src/modules/notifications/` (events, staff, client, preferences), `src/components/notifications/`; живо обновяване `src/lib/live/hub.ts` + `src/app/api/live/route.ts`
- Настройки: `src/app/app/settings/` (organization, notifications, security, privacy), `src/components/settings/` (`src/components/settings/settings-panes.tsx` списък на телефон), `src/modules/organizations/` (лого: `/api/logos`)
- „Как работи“: `src/app/app/guide/page.tsx`, `legal-guide.tsx` (за кантори), `src/components/guide/scenario-player.tsx`
- „Какво ново“: `src/lib/whats-new.ts` (версия и слайдове), `src/components/workspace/whats-new-dialog.tsx`
- „Заяви функция“: `src/modules/feature-requests/`, `src/components/feature-requests/`, `src/app/api/feature-requests/`; админ изглед `src/app/app/admin/requests/` (списък) и `src/app/app/admin/requests/[requestId]/page.tsx` (една заявка; старите линкове `?id=` пренасочват)
- Поддръжка/обратна връзка: `src/modules/support/`, `src/components/support/`
- Качване на файлове: `src/app/api/uploads/route.ts`, `src/lib/storage/`, `api/attachments`, `api/documents`

## Клиентски портал

- `src/app/access/[token]/route.ts` — обмяна на връзка за сесия; `src/modules/change-portal/session.ts`, `src/lib/crypto/portal-token.ts`
- `src/app/portal/[projectPublicId]/`, `src/app/portal/(client)/` (начало, `questions`, `documents`) — страници; `src/app/portal/dispute/[token]/`
- `src/modules/change-portal/` — одобрение/промяна/отказ (`actions.ts`), подпис, OTP проверка, пулс; `src/components/portal/`
- `src/app/api/portal/pulse/route.ts` — live за клиента

## Адвокати (дела)

- Дело = проект; страница `src/app/app/projects/[projectId]/page.tsx` с табове (Преглед, Срокове, Производства, Страни, Документи, Хонорари, Бележки), компоненти в `src/components/cases/` и `components/projects/`
- `src/modules/cases/` — заявки (`queries.ts`), действия, `search.ts` (търсене), `attention.ts` („Днес“), `import-actions.ts` (много дела: списък или Excel; UI `src/components/cases/case-import.tsx`), `labels.ts`
- Статус на цяло дело (Активно, Чака решение, Спряно, Приключено): `caseState` в `src/modules/cases/labels.ts`, `src/components/cases/case-status-badge.tsx`; меките етикети за кантори са в `globals.css` (`data-vertical`); подреждане по най-близък срок: `nextCaseEventAt` в `src/modules/calendar/queries.ts`
- Свързани дела: `src/modules/cases/link-actions.ts`, `link-queries.ts`, `links.ts`; `src/components/cases/case-links.tsx`
- Страни и ЕИК мониторинг: `src/modules/cases/party-*.ts`, `src/modules/registry/` (`monitor.ts`, `portal.ts` Търговски регистър, `watch.ts`), `src/lib/eik.ts`, `src/components/cases/case-parties.tsx`
- Конфликт на интереси: `src/modules/cases/conflicts.ts`, `src/components/cases/conflict-notice.tsx` (в „Ново дело“, „Нов клиент“ и „Страни“)
- Видове дела: `src/modules/cases/labels.ts`, `src/modules/cases/custom-kinds.ts` (собствените видове на кантората, „Друг вид…“), `src/components/cases/case-kind-field.tsx`; казуси „Извън съда“ (институция, нотариус, преговори): `isOutsideCourt` в `labels.ts`, без отделно поле в базата
- ЕПЕП: `src/modules/epep/` (`client.ts` справка, `sync.ts` четене и опашка, `case-list.ts` разчитане на поставен списък, `lookup.ts`, `src/modules/epep/reserved.ts` кога делото е обявено за решаване, `acts.ts` + `act-actions.ts` „Връчено ли ти е?“, `act-files.ts` текстът на публикуваните актове, `kinds.ts`), `src/components/cases/epep-*.tsx`; празният списък „Дела“ с вградена търсачка `src/components/cases/first-case.tsx`
- „Изчисли срок“: `src/lib/legal-deadlines.ts`, `src/components/cases/deadline-calculator.tsx`; лихви `src/lib/legal-interest.ts`, `src/modules/interest/rates.ts`, `interest-calculator.tsx`
- „Нов акт“ и „Съобщение от съда“: `src/components/cases/new-acts.tsx`, `act-deadline-sheet.tsx`, `deadline-fields.tsx`, `court-message.tsx` (`src/app/app/court-message/page.tsx`)
- Разноски и списък по чл. 80 ГПК: `src/modules/cases/costs.ts`, `cost-queries.ts`, `cost-actions.ts`, `src/components/cases/case-costs.tsx`; Word в `src/modules/documents/templates.ts`; напомняне `runCostsReminders` в `src/modules/calendar/reminders.ts`
- „Кой е отварял делото“: `src/modules/cases/access-log.ts`, `src/app/app/projects/[projectId]/access/page.tsx`, `src/app/api/cases/opened/route.ts`, Excel `src/app/api/projects/[projectId]/access/route.ts`
- Документи и шаблони: `src/modules/documents/` (`templates.ts`, `zip.ts`), `src/components/documents/`, `src/components/cases/case-file.tsx`
- Заявки за документи от клиента: `src/modules/document-requests/`, `src/components/cases/document-requests.tsx`
- Хонорари: `src/app/app/fees/` (таблица, филтри `src/app/app/fees/fee-filters.ts` + `src/app/app/fees/fees-toolbar.tsx`), статуси и цветове `src/modules/cases/fees.ts` + `src/components/cases/fee-status-badge.tsx`, Excel `src/app/api/fees/export/route.ts`, приходи по месеци и години в `src/app/app/finance/finance-content.tsx` (`IncomeByMonth`), `src/modules/cases/fee-actions.ts`, `fee-queries.ts`, `src/components/cases/case-fees.tsx`; потвърждение от клиента `src/components/portal/fee-confirmation.tsx`
- Календар: `src/app/app/calendar/`; при кантори седмицата по часове, месецът и местенето с плъзгане са в `src/components/calendar/legal-calendar.tsx` (места и часове: `src/modules/calendar/layout.ts`, цветове по вид: `labels.ts`, запис: `moveEventAction`); `src/modules/calendar/` (`ics.ts`, `reminders.ts`, `recurrence.ts` — повтарящи се срещи: всяко повторение е отделен ред с общ `series_id`; `personal` = лично, вижда го само човекът, `notOthersPersonal` в `queries.ts`; отмятане от „Днес“ `checkEventAction`), `src/components/calendar/`, фийд `src/app/api/calendar/[token]/route.ts`
- Общи правила и етикети: `src/lib/legal.ts`

## Админ на платформата

- `src/app/app/admin/page.tsx` (+ `admin-content.tsx`), `src/modules/platform-admin/` (достъп по `PLATFORM_ADMIN_EMAILS`), `src/components/admin/`
- Празнична анкета (до 2 януари 2027): `src/modules/survey/` (`config.ts` срок, въпроси и отговори по вид фирма; `actions.ts`, `queries.ts`), прозорецът в приложението `src/components/survey/survey-dialog.tsx` (отваря се от `src/app/app/layout.tsx`), резултатите `src/app/app/admin/survey/page.tsx`
- Кампания (outreach): `src/app/app/admin/outreach/page.tsx`, `src/modules/outreach/` (`send.ts`, `mailbox.ts` IMAP за отскоци), `src/components/admin/outreach-panel.tsx`

## Имейли

- Известия на телефона (web push, кантори): `src/modules/push/` (`keys.ts`, `send.ts`, `actions.ts`, `config.ts`), `src/components/push/`, `public/sw.js`; напомнянията от календара и „Днес“ в 7:30 (`runMorningPushes`) са в `src/modules/calendar/reminders.ts`
- `src/lib/email/send.ts` — SMTP + таблица `email_outbox` с повторения; `logo.ts`
- Шаблоните са в кода на домейна: известия `src/modules/notifications/client.ts|staff.ts`, поканa `src/lib/auth/invite-email.ts`, auth имейли в `src/lib/auth/server.ts`, напомняния `src/modules/change-orders/reminders.ts`, календар `src/modules/calendar/reminders.ts`

## Cron

- `deploy/cron/loop.sh` — разписание; маршрути `src/app/api/cron/*`: `email-outbox`, `outreach`, `calendar` (+`?digest=1`), `purge-accounts`, `legal-data` (регистри, 06:40), `offer-reminders`, `epep`
- Изискват `Authorization: Bearer $CRON_SECRET`; описани в `docs/deployment-notes.md`

## База данни

- `src/db/schema/index.ts` — единствената Drizzle схема; `src/db/index.ts` — връзка
- `db/migrations/` — dbmate миграции (`20261005160000_baseline.sql` е основата); не преименувай приложени
- `scripts/db-pull.sh`, `anonymize.sql`, `prod-query.sh` — копие/заявки към прод
- `scripts/check.sh` — всички проверки (типове, lint, карта, build); пуска се от `.github/workflows/check.yml` на всеки PR

## Deploy и документи

- `.github/workflows/deploy.yml` — само push към main (check, build, deploy); `deploy/deploy.sh`, `deploy/compose.yml`, `deploy/Caddyfile`, `Dockerfile`
- `docs/deployment-notes.md` (env, cron, buckets, Cloudflare), `architecture-decisions.md`, `state-machines.md`, `implementation-plan.md`, `docs/brand/`
- `video/` — Remotion за видеата на сайта (`public/video/`)
- `src/lib/env/server.ts|public.ts` — env променливи; `src/lib/money.ts`, `dates.ts`, `sofia-time.ts` — помощни
