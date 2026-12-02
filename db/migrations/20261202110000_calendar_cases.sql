-- migrate:up

-- Calendar: hearings, deadlines, meetings. An event may belong to a project (a case) and to one of
-- its proceedings. Reminders are rows with their own send time, sent by the calendar-reminders cron.
CREATE TABLE app.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES app.projects(id) ON DELETE CASCADE,
  proceeding_id uuid,
  kind text NOT NULL CHECK (kind IN ('hearing', 'deadline', 'meeting', 'task', 'other')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 200),
  location text CHECK (location IS NULL OR char_length(location) <= 200),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 4000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  all_day boolean NOT NULL DEFAULT false,
  -- Who the event is for: gets the reminders and sees it in "Моите". NULL = the whole team.
  assignee_user_id uuid,
  created_by uuid NOT NULL,
  -- Shown in the client portal ("Следващо заседание") and allowed in client reminders.
  client_visible boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'done', 'postponed', 'cancelled')),
  outcome_note text CHECK (outcome_note IS NULL OR char_length(outcome_note) <= 2000),
  -- "Отложено за …": the hearing this one was moved to.
  postponed_to_id uuid REFERENCES app.calendar_events(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX calendar_events_org_start_idx ON app.calendar_events (organization_id, starts_at);
CREATE INDEX calendar_events_project_idx ON app.calendar_events (project_id, starts_at) WHERE project_id IS NOT NULL;

CREATE TABLE app.calendar_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES app.calendar_events(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  -- Minutes before the start: 15, 60, 1440 (a day), 10080 (a week)…
  offset_minutes integer NOT NULL CHECK (offset_minutes BETWEEN 0 AND 43200),
  recipient text NOT NULL CHECK (recipient IN ('assignee', 'team', 'client')),
  send_at timestamptz NOT NULL,
  sent_at timestamptz,
  UNIQUE (event_id, offset_minutes, recipient)
);
CREATE INDEX calendar_reminders_due_idx ON app.calendar_reminders (send_at) WHERE sent_at IS NULL;

-- Private .ics subscription per member (Google / Apple / Outlook). Only the SHA-256 of the token is kept.
CREATE TABLE app.calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX calendar_feeds_user_idx ON app.calendar_feeds (organization_id, user_id) WHERE revoked_at IS NULL;

-- Last morning digest per member, so a retried cron never sends "Днес и утре" twice in a day.
CREATE TABLE app.morning_digests (
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  digest_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, digest_date)
);

-- A case (project of a law firm): its kind, and the proceedings in it. An appeal or enforcement is a
-- new proceeding in the same case, with its own court and number.
CREATE TABLE app.case_details (
  project_id uuid PRIMARY KEY REFERENCES app.projects(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  case_kind text NOT NULL DEFAULT 'civil' CHECK (case_kind IN ('civil', 'commercial', 'administrative', 'criminal', 'enforcement', 'advice')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.case_proceedings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 1,
  instance text NOT NULL CHECK (instance IN ('first', 'appeal', 'cassation', 'enforcement', 'pretrial', 'other')),
  court text CHECK (court IS NULL OR char_length(court) <= 120),
  case_number text CHECK (case_number IS NULL OR char_length(case_number) <= 60),
  panel text CHECK (panel IS NULL OR char_length(panel) <= 120),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'decided', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_proceedings_project_idx ON app.case_proceedings (project_id, position);

ALTER TABLE app.calendar_events
  ADD CONSTRAINT calendar_events_proceeding_fk FOREIGN KEY (proceeding_id) REFERENCES app.case_proceedings(id) ON DELETE SET NULL;

-- File store per project: folders are a path string, every upload of the same name is a new version.
CREATE TABLE app.project_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  folder text NOT NULL DEFAULT '' CHECK (char_length(folder) <= 200),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  -- Key in the project-documents bucket: <organization_id>/<project_id>/<id>.<ext>
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  version integer NOT NULL DEFAULT 1,
  -- The newest version of the same file points to the one it replaced.
  replaces_id uuid REFERENCES app.project_documents(id) ON DELETE SET NULL,
  is_latest boolean NOT NULL DEFAULT true,
  uploaded_by_user_id uuid,
  -- Set when the client uploaded it from the portal.
  uploaded_by_contact_id uuid,
  client_visible boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_documents_project_idx ON app.project_documents (project_id, folder, name) WHERE deleted_at IS NULL;
CREATE INDEX project_documents_org_idx ON app.project_documents (organization_id) WHERE deleted_at IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.calendar_events, app.calendar_reminders, app.calendar_feeds,
      app.morning_digests, app.case_details, app.case_proceedings, app.project_documents TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.project_documents;
ALTER TABLE app.calendar_events DROP CONSTRAINT calendar_events_proceeding_fk;
DROP TABLE app.case_proceedings;
DROP TABLE app.case_details;
DROP TABLE app.morning_digests;
DROP TABLE app.calendar_feeds;
DROP TABLE app.calendar_reminders;
DROP TABLE app.calendar_events;
