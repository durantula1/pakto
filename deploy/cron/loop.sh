#!/bin/sh
# Wakes every minute; the daily jobs run in the minute their time is reached (Europe/Sofia).
# CRON_DAILY_JOBS=off (in /opt/pakto/.env) holds the daily jobs back, e.g. while the server has only a copy of the data.
call() { curl -fsS --max-time "${2:-120}" -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/$1" >/dev/null || echo "$(date -Iseconds) cron $1 failed"; }
while true; do
  now=$(date +%H%M)
  call email-outbox
  call outreach
  if [ "${CRON_DAILY_JOBS:-on}" != off ]; then
    call calendar
    [ "$now" = "0300" ] && call purge-accounts
    [ "$now" = "0640" ] && call legal-data 600 &
    [ "$now" = "0700" ] && call offer-reminders
    [ "$now" = "0730" ] && call "calendar?digest=1"
    # ЕПЕП: every ten minutes from 06:00 to 20:00; a run that is still going makes the next one return at once.
    case "$now" in
      0[6-9]?0|1[0-9]?0|2000) call epep 600 & ;;
    esac
  fi
  sleep $((60 - $(date +%S | sed 's/^0//')))
done
