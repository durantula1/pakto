-- migrate:up
-- Who opens Pakto from the home screen icon of a phone, per company and kind of phone.

CREATE TABLE app.app_opens (
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app.auth_users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('iphone', 'android')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, platform)
);

CREATE INDEX app_opens_user_idx ON app.app_opens (user_id);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.app_opens TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.app_opens;
