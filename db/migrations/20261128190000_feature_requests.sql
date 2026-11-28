-- migrate:up

-- "Заяви функция": a company asks Pakto for something it misses and follows it until release.
-- Each company sees only its own requests; the platform admin (/app/admin/requests) sees all of them.
CREATE TYPE app.feature_request_status AS ENUM ('received', 'reviewing', 'planned', 'in_progress', 'released', 'declined');

CREATE TABLE app.feature_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Shown as ЗФ-007; one sequence for all companies, so the admin can name a request unambiguously.
  number bigint GENERATED ALWAYS AS IDENTITY,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  body text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 2000),
  module text NOT NULL CHECK (module IN ('projects', 'offers', 'tasks', 'finance', 'catalog', 'portal', 'other')),
  -- Key in the feature-requests bucket: <organization_id>/<id>.<png|jpg|webp>.
  image_path text,
  status app.feature_request_status NOT NULL DEFAULT 'received',
  -- Set when the request becomes "planned": the promise is done within a month.
  due_on date,
  -- The one answer from Pakto that the company sees.
  reply text CHECK (reply IS NULL OR char_length(reply) <= 2000),
  replied_at timestamptz,
  -- Only the platform admin sees this.
  internal_note text,
  -- Requests about the same thing point to one primary request; its status changes carry over to them.
  merged_into_id uuid REFERENCES app.feature_requests(id) ON DELETE SET NULL,
  -- Filled on release: the name for everyone and where to find it ("Плащания → Изтегли → Excel").
  release_title text,
  release_where text,
  released_at timestamptz,
  -- When the company last opened its requests; a newer reply or status change shows the blue dot.
  seen_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (merged_into_id IS NULL OR merged_into_id <> id)
);

CREATE UNIQUE INDEX feature_requests_number_idx ON app.feature_requests (number);
CREATE INDEX feature_requests_org_created_idx ON app.feature_requests (organization_id, created_at DESC);
CREATE INDEX feature_requests_status_idx ON app.feature_requests (status, created_at DESC);
CREATE INDEX feature_requests_merged_idx ON app.feature_requests (merged_into_id) WHERE merged_into_id IS NOT NULL;
CREATE INDEX feature_requests_released_idx ON app.feature_requests (released_at) WHERE released_at IS NOT NULL AND merged_into_id IS NULL;

-- Append-only status history for the "Докъде е стигнала" timeline.
CREATE TABLE app.feature_request_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES app.feature_requests(id) ON DELETE CASCADE,
  status app.feature_request_status NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feature_request_events_request_idx ON app.feature_request_events (request_id, created_at);

-- Released features the user has already seen in "Какво ново"; NULL = since the welcome screens.
ALTER TABLE app.profiles ADD COLUMN features_seen_at timestamptz;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE ON app.feature_requests TO pakto_app;
    GRANT SELECT, INSERT ON app.feature_request_events TO pakto_app;
  END IF;
END
$$;

-- migrate:down

ALTER TABLE app.profiles DROP COLUMN features_seen_at;
DROP TABLE app.feature_request_events;
DROP TABLE app.feature_requests;
DROP TYPE app.feature_request_status;
