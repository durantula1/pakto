-- migrate:up

-- Related cases: an appeal or a private appeal (частна жалба) is often a separate case with its own number.
-- project_id is the later case (the higher instance or the appeal), related_project_id the case it comes from.
CREATE TABLE app.case_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  related_project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('higher_instance', 'private_appeal', 'other')),
  -- The act under appeal, in the lawyer's words ("Определение № 123 от 10.11.2025").
  appealed_act text CHECK (appealed_act IS NULL OR char_length(appealed_act) <= 200),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (project_id <> related_project_id),
  UNIQUE (project_id, related_project_id)
);
CREATE INDEX case_links_related_idx ON app.case_links (related_project_id);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.case_links TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.case_links;
