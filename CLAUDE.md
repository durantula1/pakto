# CLAUDE.md

@AGENTS.md

Старт: започни от `docs/map.md`, за да намериш файловете. Ако добавиш или преместиш функционалност, обнови `docs/map.md` в същия PR (`node scripts/check-map.mjs` проверява пътищата).

## Commands

pnpm 11 on Node 24.19+. There is no test suite on purpose (AGENTS.md).

```bash
pnpm dev            # next dev on :3000 (also the "dev" entry in .claude/launch.json)
scripts/check.sh    # what CI runs on every PR: typegen, typecheck, lint, code map, build
pnpm format         # prettier --write . (default settings, no config file)
pnpm db:up          # local Postgres 17 + Mailpit; emails at http://localhost:8025
pnpm db:migrate     # apply db/migrations/ (dbmate); pnpm db:new name creates one
pnpm db:pull        # anonymized copy of the server database
pnpm video:render   # re-render public/video/*.mp4 + posters; do it after portal/email UI changes
```

Done when `scripts/check.sh` passes and touched files are formatted. Run it once at the end, not after each step; while working, check only what you changed, once, and do not re-run passing checks, benchmark or compare old and new unless asked.
Do what was asked. If you notice other work worth doing, list it at the end and leave it alone.
For a migration, a hard-to-reproduce bug, or a fix Mitko wants verified in a local build before deploy, check as much as needed.

## Product

Pakto (formerly MadeFlow) is a mobile-first pilot for agreed offers, change orders, deadlines, stages and payments. UI copy is Bulgarian; keep user-facing strings in Bulgarian. The pilot does not issue invoices. Accepted design: `docs/architecture-decisions.md`, `docs/state-machines.md`. Every env var, cron job and storage bucket is listed in `docs/deployment-notes.md`; update it when you add one, so the server setup stays reproducible.

## Rules and why

- **Staff and clients are separate identities.** Clients have no auth account, only a device-session cookie scoped to one project; only SHA-256 hashes of tokens are stored, and changing `PORTAL_LINK_SECRET` invalidates every client link.
- **Every query filters by `organizationId` from `requireTenantContext()`.** It is the only tenant isolation. The browser never reads business tables; all access is server-side through Drizzle.
- **Sent offers are immutable.** A database trigger protects content, frozen timestamp and hash after `sent`; a revision creates a new row. `portal_decisions` and `timeline_events` are append-only.
- **Keep the Drizzle schema (`src/db/schema/index.ts`) in sync with every SQL migration.** Never rename an applied migration: dbmate tracks them by filename, so a rename re-applies it on the server. The app role `pakto_app` cannot change the schema; `pakto_owner` runs migrations.
- **`src/proxy.ts` must stay next to `src/app`.** Next 16 ignores a root `proxy.ts`. It only checks that the session cookie exists; pages verify the session themselves.
- **Cloudflare is in front of pakto.net (HTTP(S) only).** Anything that uses SSH (deploy, `scripts/db-pull.sh`) goes to the VPS IP `187.7.64.36`, never `pakto.net`. Details in `docs/deployment-notes.md`.
- **Merging to `main` deploys to production.** Do not merge without Mitko's explicit yes.
- **Copy:** say "проект", never "обект" (the product is used outside construction too).
- **Brand "Ясно":** use the tokens in `src/app/globals.css` (`--paper`, `--ink`, `--blue`, status colours `--ok`/`--warn`/`--late`, each meaning one thing); square corners, 1px ink lines, no shadows. Fonts are Inter Tight and IBM Plex Mono because they draw standard Cyrillic under `lang="bg"`; do not switch to fonts with Bulgarian-form letters (Manrope, Unbounded, Cormorant, Lora, Sofia Sans).

Destructive git/gh commands and reading `.env` files are blocked in `.claude/settings.json`.
