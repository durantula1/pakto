-- migrate:up

-- Firm type. "legal" (адвокатска кантора) changes the words in the app (дело, хонорар), turns on the
-- calendar and shows offers as "Предложение за хонорар". Other firms keep "general" and see no change.
ALTER TABLE app.organizations
  ADD COLUMN vertical text NOT NULL DEFAULT 'general',
  ADD CONSTRAINT organizations_vertical_check CHECK (vertical IN ('general', 'legal')),
  -- Offers become a module the owner can switch off; the data stays.
  ADD COLUMN offers_enabled boolean NOT NULL DEFAULT true,
  -- Calendar with hearings, deadlines and meetings, reminders by email and the .ics subscription.
  ADD COLUMN calendar_enabled boolean NOT NULL DEFAULT false,
  -- The 7:30 "Днес и утре" email to each member with today's and tomorrow's events.
  ADD COLUMN morning_digest_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE app.organizations DROP CONSTRAINT organizations_work_profile_check;
ALTER TABLE app.organizations
  ADD CONSTRAINT organizations_work_profile_check CHECK (work_profile IS NULL OR work_profile IN ('solo', 'team', 'contract', 'legal'));

-- migrate:down

ALTER TABLE app.organizations DROP CONSTRAINT organizations_work_profile_check;
UPDATE app.organizations SET work_profile = 'team' WHERE work_profile = 'legal';
ALTER TABLE app.organizations
  ADD CONSTRAINT organizations_work_profile_check CHECK (work_profile IS NULL OR work_profile IN ('solo', 'team', 'contract'));
ALTER TABLE app.organizations
  DROP CONSTRAINT organizations_vertical_check,
  DROP COLUMN vertical,
  DROP COLUMN offers_enabled,
  DROP COLUMN calendar_enabled,
  DROP COLUMN morning_digest_enabled;
