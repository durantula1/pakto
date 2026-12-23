-- migrate:up

-- Repeating meetings: every occurrence is an ordinary row; the rows of one series share series_id,
-- so reminders, the digest, the .ics feed and the lists work unchanged.
ALTER TABLE app.calendar_events ADD COLUMN series_id uuid;
CREATE INDEX calendar_events_series_idx ON app.calendar_events (series_id, starts_at) WHERE series_id IS NOT NULL;

-- migrate:down

DROP INDEX app.calendar_events_series_idx;
ALTER TABLE app.calendar_events DROP COLUMN series_id;
