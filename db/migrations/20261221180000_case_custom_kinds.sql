-- migrate:up

-- A law firm's own case kinds ("Друг вид…"): written once, then offered in that firm's list.
CREATE TABLE app.case_custom_kinds (
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, name)
);

ALTER TABLE app.case_details
  ADD COLUMN custom_kind text CHECK (custom_kind IS NULL OR char_length(custom_kind) BETWEEN 2 AND 60);
ALTER TABLE app.case_details DROP CONSTRAINT case_details_case_kind_check;
ALTER TABLE app.case_details
  ADD CONSTRAINT case_details_case_kind_check
  CHECK (case_kind IN ('civil', 'commercial', 'administrative', 'admin_penal', 'criminal', 'enforcement', 'advice', 'other'));

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, DELETE ON app.case_custom_kinds TO pakto_app;
  END IF;
END $$;

-- migrate:down

UPDATE app.case_details SET case_kind = 'civil' WHERE case_kind = 'other';
ALTER TABLE app.case_details DROP CONSTRAINT case_details_case_kind_check;
ALTER TABLE app.case_details
  ADD CONSTRAINT case_details_case_kind_check
  CHECK (case_kind IN ('civil', 'commercial', 'administrative', 'admin_penal', 'criminal', 'enforcement', 'advice'));
ALTER TABLE app.case_details DROP COLUMN custom_kind;
DROP TABLE app.case_custom_kinds;
