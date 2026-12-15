-- migrate:up

-- How a claimed reminder ended: sent, skipped (outcome_note says why) or failed after several tries.
-- A failed try releases sent_at, so the next run tries again; attempts counts the tries.
ALTER TABLE app.calendar_reminders
  ADD COLUMN outcome text CHECK (outcome IN ('sent', 'skipped', 'failed')),
  ADD COLUMN outcome_note text,
  ADD COLUMN attempts integer NOT NULL DEFAULT 0;
-- Reminders sent before this column existed count as sent.
UPDATE app.calendar_reminders SET outcome = 'sent' WHERE sent_at IS NOT NULL;

-- A claim filed in court that has no case number yet: ЕПЕП is asked by the incoming number of the
-- document until the case is formed, then the proceeding is linked as usual.
ALTER TABLE app.case_proceedings
  ADD COLUMN epep_filing_court_id integer,
  ADD COLUMN epep_filing_kind_id integer,
  ADD COLUMN epep_filing_number integer,
  ADD COLUMN epep_filing_year integer,
  ADD COLUMN epep_filing_since timestamptz,
  ADD COLUMN epep_filing_checked_at timestamptz,
  ADD COLUMN epep_filing_note text;

-- "Поискай документ": what the firm needs from the client for a case. The client uploads it in the
-- portal; the lawyer accepts it or returns it with a reason.
CREATE TABLE app.document_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 200),
  note text CHECK (char_length(note) <= 2000),
  due_on date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'received', 'accepted', 'cancelled')),
  -- Why the last upload was sent back; cleared when the client uploads again.
  return_reason text CHECK (char_length(return_reason) <= 1000),
  document_id uuid REFERENCES app.project_documents(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  received_at timestamptz,
  accepted_at timestamptz,
  reminded_at timestamptz
);
CREATE INDEX document_requests_project_idx ON app.document_requests (project_id, created_at);
CREATE INDEX document_requests_open_idx ON app.document_requests (organization_id, status)
  WHERE status IN ('open', 'received');

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.document_requests TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.document_requests;
ALTER TABLE app.case_proceedings
  DROP COLUMN epep_filing_court_id,
  DROP COLUMN epep_filing_kind_id,
  DROP COLUMN epep_filing_number,
  DROP COLUMN epep_filing_year,
  DROP COLUMN epep_filing_since,
  DROP COLUMN epep_filing_checked_at,
  DROP COLUMN epep_filing_note;
ALTER TABLE app.calendar_reminders
  DROP COLUMN outcome,
  DROP COLUMN outcome_note,
  DROP COLUMN attempts;
