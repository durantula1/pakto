-- migrate:up

-- The holiday survey in the app: one row per person, kept also when they close it without answering
-- (rating stays null), so it never opens for them again. Only the platform admin reads the answers.
CREATE TABLE app.survey_responses (
  survey text NOT NULL,
  user_id uuid NOT NULL REFERENCES app.profiles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  areas text[] NOT NULL DEFAULT '{}',
  comment text CHECK (comment IS NULL OR char_length(comment) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (survey, user_id)
);
CREATE INDEX survey_responses_organization_idx ON app.survey_responses (organization_id);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.survey_responses TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.survey_responses;
