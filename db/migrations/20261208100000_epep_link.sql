-- migrate:up

-- A proceeding can be linked to a case in the public lookup of ЕПЕП (ecase.justice.bg): the court, kind, number
-- and year find it there; the hearings and acts are then copied here every day.
ALTER TABLE app.case_proceedings
  ADD COLUMN epep_court_id integer,
  ADD COLUMN epep_case_kind_id integer,
  ADD COLUMN epep_reg_number integer,
  ADD COLUMN epep_reg_year integer,
  -- ЕПЕП's own id of the case, found by the search and kept after that.
  ADD COLUMN epep_gid uuid,
  ADD COLUMN epep_judge text,
  ADD COLUMN epep_linked_by uuid,
  ADD COLUMN epep_synced_at timestamptz,
  ADD COLUMN epep_sync_error text,
  ADD COLUMN epep_fail_count integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT case_proceedings_epep_link_check CHECK (
    (epep_court_id IS NULL AND epep_case_kind_id IS NULL AND epep_reg_number IS NULL AND epep_reg_year IS NULL)
    OR (epep_court_id IS NOT NULL AND epep_case_kind_id IS NOT NULL AND epep_reg_number IS NOT NULL AND epep_reg_year IS NOT NULL)
  );
CREATE INDEX case_proceedings_epep_due_idx ON app.case_proceedings (epep_synced_at NULLS FIRST) WHERE epep_court_id IS NOT NULL;

CREATE TABLE app.epep_hearings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  proceeding_id uuid NOT NULL REFERENCES app.case_proceedings(id) ON DELETE CASCADE,
  epep_gid uuid NOT NULL,
  -- The time as last seen in ЕПЕП, so a change there moves the calendar event and a manual edit is not undone.
  starts_at timestamptz NOT NULL,
  hearing_type text,
  result text,
  is_canceled boolean NOT NULL DEFAULT false,
  court_room text,
  calendar_event_id uuid REFERENCES app.calendar_events(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proceeding_id, epep_gid)
);

CREATE TABLE app.epep_acts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  proceeding_id uuid NOT NULL REFERENCES app.case_proceedings(id) ON DELETE CASCADE,
  epep_gid uuid NOT NULL,
  kind text,
  number text,
  signed_on date,
  in_power_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proceeding_id, epep_gid)
);
CREATE INDEX epep_acts_proceeding_idx ON app.epep_acts (proceeding_id, signed_on DESC);

-- ЕПЕП's own numbers for the courts and case kinds, read from its search form (not secret, shared by everyone).
CREATE TABLE app.epep_courts (
  id integer PRIMARY KEY,
  name text NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE app.epep_case_kinds (
  id integer PRIMARY KEY,
  name text NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.epep_hearings, app.epep_acts, app.epep_courts, app.epep_case_kinds TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.epep_case_kinds;
DROP TABLE app.epep_courts;
DROP TABLE app.epep_acts;
DROP TABLE app.epep_hearings;
DROP INDEX app.case_proceedings_epep_due_idx;
ALTER TABLE app.case_proceedings
  DROP CONSTRAINT case_proceedings_epep_link_check,
  DROP COLUMN epep_fail_count,
  DROP COLUMN epep_sync_error,
  DROP COLUMN epep_synced_at,
  DROP COLUMN epep_linked_by,
  DROP COLUMN epep_judge,
  DROP COLUMN epep_gid,
  DROP COLUMN epep_reg_year,
  DROP COLUMN epep_reg_number,
  DROP COLUMN epep_case_kind_id,
  DROP COLUMN epep_court_id;
