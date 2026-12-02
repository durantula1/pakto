#!/usr/bin/env bash
# Screenshots of the key screens (phone and desktop) without Docker: local Postgres + Mailpit + the e2e dev server.
# Usage: shots.sh [outdir]      (default /tmp/pakto-shots; phone/ and desktop/ inside)
# It runs e2e/11-mobile.spec.ts (client portal on a phone, offer, approval with code, staff screens)
# and e2e/12-desktop.spec.ts (the same on desktop, plus /app/admin). Only the throw-away pakto_e2e database is touched.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
OUT="${1:-/tmp/pakto-shots}"; mkdir -p "$OUT"

# 1. Postgres (the system cluster; password for the postgres role is set to a throw-away value)
if ! pg_isready -q -h localhost; then pg_ctlcluster "$(ls /usr/lib/postgresql | tail -1)" main start; sleep 3; fi
export PGPASSWORD="${PGPASSWORD:-postgres}"
if ! psql -h localhost -U postgres -c 'select 1' >/dev/null 2>&1; then
  su postgres -c "psql -c \"alter role postgres password '$PGPASSWORD'\"" >/dev/null
fi
export E2E_PG_ADMIN="postgres://postgres@localhost:5432"

# 2. Mailpit (SMTP :1025, API :8025): downloaded once into ~/.cache
MP="$HOME/.cache/pakto/mailpit"
if [ ! -x "$MP" ]; then
  mkdir -p "$(dirname "$MP")"
  curl -fsSL https://github.com/axllent/mailpit/releases/latest/download/mailpit-linux-amd64.tar.gz | tar -xz -C "$(dirname "$MP")" mailpit
fi
curl -s -o /dev/null localhost:8025/api/v1/info || { nohup "$MP" >/tmp/mailpit.log 2>&1 & sleep 2; }

# 3. .env.local (git-ignored) with throw-away secrets; the demo user is a platform admin so /app/admin renders
if [ ! -f .env.local ]; then
  cat > .env.local <<ENV
NEXT_PUBLIC_APP_URL=http://localhost:3000
DATABASE_URL=postgres://pakto_app:pakto_dev@127.0.0.1:5432/pakto_e2e
DATABASE_SSL=false
PORTAL_LINK_SECRET=$(openssl rand -hex 24)
CRON_SECRET=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -hex 24)
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
EMAIL_FROM=Pakto <info@pakto.net>
PLATFORM_ADMIN_EMAILS=demo@pakto.local
ENV
fi

# 4. Playwright with the preinstalled Chromium
export E2E_CHROMIUM="${E2E_CHROMIUM:-/opt/pw-browsers/chromium}"
[ -x "$E2E_CHROMIUM" ] || E2E_CHROMIUM="$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)"
export E2E_SHOTS="$OUT/phone" E2E_SHOTS_DESKTOP="$OUT/desktop"
pnpm -s exec playwright test e2e/11-mobile.spec.ts e2e/12-desktop.spec.ts --trace off
echo "Screenshots: $OUT"; ls "$OUT"/phone "$OUT"/desktop
