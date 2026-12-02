#!/usr/bin/env bash
# Common read-only questions about production (uses scripts/prod-query.sh, so it can never write).
#   scripts/prod-stats.sh            # all of them
#   scripts/prod-stats.sh signups|emails|offers
set -euo pipefail
Q="$(dirname "$0")/prod-query.sh"
what="${1:-all}"
run() { echo "== $1"; "$Q" "$2"; }

[[ "$what" == all || "$what" == signups ]] && run "Регистрации по дни (14 дни)" \
  "select created_at::date as day, count(*) from app.auth_users where created_at > now() - interval '14 days' group by 1 order by 1 desc"
[[ "$what" == all || "$what" == emails ]] && run "Имейли: 24 ч и неизпратени" \
  "select status, count(*) from app.email_outbox where created_at > now() - interval '24 hours' or status in ('queued','failed') group by 1"
[[ "$what" == all || "$what" == offers ]] && run "Версии на оферти по статус" \
  "select status, count(*) from app.change_order_revisions group by 1 order by 2 desc"
exit 0
