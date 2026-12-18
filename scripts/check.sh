#!/usr/bin/env bash
# The checks every change must pass: types, lint, code map, production build.
# Runs in CI on every pull request (.github/workflows/check.yml) and works from a fresh clone.
# There is no test suite on purpose (AGENTS.md); add tests here if that ever changes.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n==> %s\n' "$1"; }

step "next typegen"
pnpm exec next typegen
step "typecheck"
pnpm typecheck
step "lint"
pnpm lint
step "code map"
node scripts/check-map.mjs
step "build"
# Build-only placeholders, same as deploy.yml: nothing connects or signs anything at build time.
NEXT_PUBLIC_APP_URL=https://pakto.net \
  NEXT_TELEMETRY_DISABLED=1 \
  DATABASE_URL=postgres://build:build@localhost:5432/build \
  BETTER_AUTH_SECRET=build-only-placeholder-not-used-at-runtime-0000 \
  PORTAL_LINK_SECRET=build-only-placeholder-not-used-at-runtime-0000 \
  pnpm build
printf '\nAll checks passed.\n'
