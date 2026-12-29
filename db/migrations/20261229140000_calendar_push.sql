-- migrate:up
-- Two new kinds of phone notifications for law firms: "agenda" (hearings and meetings) and "today" (07:30).

ALTER TABLE app.push_subscriptions
  ALTER COLUMN kinds SET DEFAULT '{act,hearing,deadline,client,agenda,today}';

-- Devices that already hear about deadlines get both; each can be switched off in Настройки, Известия.
UPDATE app.push_subscriptions
SET kinds = kinds || '{agenda,today}'::text[]
WHERE 'deadline' = ANY (kinds) AND NOT kinds && '{agenda,today}'::text[];

-- Who already got the 07:30 notification, so two runs of the cron never send it twice.
CREATE TABLE app.morning_pushes (
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app.auth_users(id) ON DELETE CASCADE,
  push_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, push_date)
);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.morning_pushes TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.morning_pushes;
UPDATE app.push_subscriptions
SET kinds = array_remove(array_remove(kinds, 'agenda'), 'today');
ALTER TABLE app.push_subscriptions
  ALTER COLUMN kinds SET DEFAULT '{act,hearing,deadline,client}';
