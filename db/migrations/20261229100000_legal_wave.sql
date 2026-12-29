-- migrate:up

-- ЕПЕП is read more often: when a proceeding was last asked for, also when the answer was a failure (epep_synced_at
-- stays the last good reading), so a failing case waits its turn.
ALTER TABLE app.case_proceedings ADD COLUMN epep_checked_at timestamptz;
UPDATE app.case_proceedings SET epep_checked_at = epep_synced_at WHERE epep_synced_at IS NOT NULL;
DROP INDEX app.case_proceedings_epep_due_idx;
CREATE INDEX case_proceedings_epep_due_idx ON app.case_proceedings (epep_checked_at NULLS FIRST) WHERE epep_court_id IS NOT NULL;

-- "Нов акт. Връчено ли ти е?": null for the history and for acts that carry no deadline.
ALTER TABLE app.epep_acts
  ADD COLUMN service_state text CHECK (service_state IN ('waiting', 'deadline', 'dismissed')),
  ADD COLUMN served_on date,
  ADD COLUMN ask_again_on date,
  ADD COLUMN deadline_event_id uuid REFERENCES app.calendar_events(id) ON DELETE SET NULL,
  -- The published text of the act: 'saved' has a document, 'missing' means the court has not published it (yet).
  ADD COLUMN file_state text CHECK (file_state IN ('saved', 'missing')),
  ADD COLUMN file_checked_at timestamptz,
  ADD COLUMN file_tries integer NOT NULL DEFAULT 0,
  ADD COLUMN document_id uuid REFERENCES app.project_documents(id) ON DELETE SET NULL,
  ADD COLUMN body_text text;
CREATE INDEX epep_acts_waiting_idx ON app.epep_acts (organization_id, ask_again_on) WHERE service_state = 'waiting';

-- "Клиентът вижда заседанията от съда", per case; off until the lawyer turns it on.
ALTER TABLE app.case_details ADD COLUMN share_hearings boolean NOT NULL DEFAULT false;

-- The second code at sign-in (Better Auth's two-factor plugin).
ALTER TABLE app.auth_users ADD COLUMN two_factor_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE app.auth_two_factors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app.auth_users(id) ON DELETE CASCADE,
  secret text NOT NULL,
  backup_codes text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  failed_verification_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);
CREATE UNIQUE INDEX auth_two_factors_user_uidx ON app.auth_two_factors (user_id);

-- "Кой е отварял делото". Written once and kept 12 months; the daily clean-up deletes older rows.
CREATE TABLE app.case_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  user_id uuid,
  contact_id uuid,
  action text NOT NULL CHECK (action IN ('open', 'view_file', 'download_file', 'download_all', 'portal_open', 'portal_file')),
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_access_log_project_idx ON app.case_access_log (project_id, created_at DESC);
CREATE INDEX case_access_log_age_idx ON app.case_access_log (created_at);

CREATE FUNCTION app.protect_case_access_log() RETURNS trigger
  LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND (OLD.created_at < now() - interval '12 months'
      OR current_setting('app.purge_organization', true) = OLD.organization_id::text) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'case_access_log is append-only';
END $$;
CREATE TRIGGER case_access_log_append_only BEFORE DELETE OR UPDATE ON app.case_access_log
  FOR EACH ROW EXECUTE FUNCTION app.protect_case_access_log();

-- "Разноски": what the client paid for the case, for the list under чл. 80 ГПК.
CREATE TABLE app.case_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('fee', 'state_fee', 'expert', 'other')),
  title text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  paid_on date,
  document_id uuid REFERENCES app.project_documents(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_costs_project_idx ON app.case_costs (project_id, created_at);
-- When the list was last made, and for which hearing the reminder went out.
ALTER TABLE app.case_details ADD COLUMN costs_listed_at timestamptz;
ALTER TABLE app.calendar_events ADD COLUMN costs_reminded_at timestamptz;

-- Notifications on the phone: one row per browser that allowed them.
CREATE TABLE app.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app.auth_users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  kinds text[] NOT NULL DEFAULT '{act,hearing,deadline,client}',
  device text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_sent_at timestamptz
);
CREATE INDEX push_subscriptions_user_idx ON app.push_subscriptions (user_id);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.auth_two_factors, app.case_costs, app.push_subscriptions TO pakto_app;
    GRANT SELECT, INSERT, DELETE ON app.case_access_log TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.push_subscriptions;
ALTER TABLE app.calendar_events DROP COLUMN costs_reminded_at;
ALTER TABLE app.case_details DROP COLUMN costs_listed_at;
DROP TABLE app.case_costs;
DROP TABLE app.case_access_log;
DROP FUNCTION app.protect_case_access_log();
DROP TABLE app.auth_two_factors;
ALTER TABLE app.auth_users DROP COLUMN two_factor_enabled;
ALTER TABLE app.case_details DROP COLUMN share_hearings;
DROP INDEX app.epep_acts_waiting_idx;
ALTER TABLE app.epep_acts
  DROP COLUMN body_text, DROP COLUMN document_id, DROP COLUMN file_tries, DROP COLUMN file_checked_at,
  DROP COLUMN file_state, DROP COLUMN deadline_event_id, DROP COLUMN ask_again_on, DROP COLUMN served_on,
  DROP COLUMN service_state;
DROP INDEX app.case_proceedings_epep_due_idx;
CREATE INDEX case_proceedings_epep_due_idx ON app.case_proceedings (epep_synced_at NULLS FIRST) WHERE epep_court_id IS NOT NULL;
ALTER TABLE app.case_proceedings DROP COLUMN epep_checked_at;
