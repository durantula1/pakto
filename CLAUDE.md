# CLAUDE.md

@AGENTS.md

Pakto (преди MadeFlow): mobile-first пилот за договорени оферти, промени, срокове, етапи и плащания на ремонтни и други проекти. Интерфейсът и документите са на български. Поток: проект → чернова → замразена (изпратена) версия → защитен клиентски линк → клиентът одобрява, иска промяна или отказва. Без фактури.

## Команди

pnpm 11, Node 24.19+. `pnpm dev` (:3000), `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm build`, `pnpm db:up` + `pnpm db:migrate` (Postgres 17 + Mailpit), `pnpm db:pull`, `pnpm video:render`. Преди commit: `.claude/skills/verify/scripts/check.sh` (typecheck + lint + prettier). Тестове се пускат само по изрична молба (AGENTS.md).

## Архитектура

- **Две идентичности.** Служителите: Better Auth (`src/lib/auth/server.ts`, `app.auth_*`); сървърният код взима контекста през `requireTenantContext()` → `requireProjectCapability()` → `can(member, "…")` (`src/lib/authz/`). Клиентите нямат акаунт: `/access/[token]` дава сесия за един проект (`src/modules/change-portal/session.ts`); пазят се само SHA-256 хешове.
- **Данните само от сървъра** (Drizzle, `getDatabase()`), всяка заявка филтрира по `organizationId`. Файлове: `FILES_DIR` през `src/lib/storage/`.
- **Модули** `src/modules/<домейн>/`: `queries.ts` (DTO за Server Components), `actions.ts` (`"use server"`, zod → достъп → Drizzle → `revalidatePath` → `{ error?, ok? }`), останалото е логика. `src/app` е тънък; компонентите са в `src/components/`.
- **Офертите са версии и са неизменни след `sent`** (`change_orders` → `change_order_revisions`, хеш и тригер в базата). `portal_decisions` и `timeline_events` са само за добавяне. Търговското решение и статусът на работата са две различни машини.
- Миграции: `db/migrations/` (dbmate, `pnpm db:new име`); схемата на Drizzle е един файл `src/db/schema/index.ts` и се пази синхронна с SQL.

## Кой файл кога се чете

- Дизайн, цветове, шрифтове, лого: `docs/claude/brand.md`
- Текстове, имейли, изпращач: `docs/claude/copy-and-email.md`
- Прод, SSH, прод база, деплой: `docs/claude/prod.md` (подробно: `docs/deployment-notes.md`; ново env/cron/bucket → обнови го)
- Архитектурни решения, машини на състоянията, план: `docs/architecture-decisions.md`, `docs/state-machines.md`, `docs/implementation-plan.md`
- E2E сценарии и как се пускат: `e2e/README.md`

## Gotchas

- `pakto.net` е блокиран от прокси-то на облачния sandbox: живата версия се гледа през Mac-а на Mitko (Remote Control).
- SSH към прод може да е блокиран: тогава Mitko сам пуска read-only командата. SSH е към `187.7.64.36`, не към `pakto.net` (Cloudflare). Към прод никога не се пише.
- Копирайт: „проект“, никога „обект“. Имейлите до клиенти са на „Вие“. Изпращач `info@pakto.net` през `smtp.hostinger.com:465` (`deploy/compose.yml`); прод е Hostinger VPS srv2036017.
- `src/proxy.ts` (не `middleware`) трябва да е до `src/app`; коренен `proxy.ts` се игнорира.
- Смяна на `PORTAL_LINK_SECRET` обезсилва всички клиентски линкове; на `BETTER_AUTH_SECRET` изкарва всички служители.
- Пренасочвания в route handlers: `appUrl()`, не `request.url` (зад Caddy е `0.0.0.0:3000`).
- Не сменяй шрифтовете към такива с български форми; не преименувай приложени миграции; миграциите са само напред и трябва да работят и със стария код.
- Пощенските DNS записи са „DNS only“ в Cloudflare; AI „Training“ никога на Block (Googlebot спира да индексира).
- Версиите в `src/lib/legal.ts` и `src/lib/whats-new.ts` показват банер/диалог на всички: e2e помощникът `markWhatsNewSeen()` ги чете от кода, но нови блокиращи екрани ще счупят сценариите.
