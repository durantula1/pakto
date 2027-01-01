-- migrate:up

-- A lawyer's own meeting or task: only the person it is for sees it. Never part of a case or shown to a client.
ALTER TABLE app.calendar_events
  ADD COLUMN personal boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT calendar_events_personal_check
    CHECK (NOT personal OR (project_id IS NULL AND NOT client_visible));

-- migrate:down

ALTER TABLE app.calendar_events
  DROP CONSTRAINT calendar_events_personal_check,
  DROP COLUMN personal;
