-- migrate:up

-- Legal interest rate per half-year (чл. 86 ЗЗД, ПМС № 426/2014). Until 2025: БНБ base rate (ОЛП) in force on
-- 1 January / 1 July plus 10 points; from 2026: ECB main refinancing rate in force that day plus 8 points.
-- The БНБ rows never change (ОЛП is no longer published); the ECB rows are added by the legal-data cron.
CREATE TABLE app.legal_interest_rates (
  period_start date PRIMARY KEY CHECK (extract(day FROM period_start) = 1 AND extract(month FROM period_start) IN (1, 7)),
  base_rate numeric(6, 3) NOT NULL,
  margin numeric(5, 2) NOT NULL,
  source text NOT NULL CHECK (source IN ('bnb', 'ecb')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- БНБ ОЛП in force on 1 January / 1 July (bnb.bg, checked 14.12.2026) and the ECB rate for 2026. Later half-years
-- come from the ECB by the legal-data cron.
INSERT INTO app.legal_interest_rates (period_start, base_rate, margin, source) VALUES
  ('2005-01-01', 2.37, 10, 'bnb'),
  ('2005-07-01', 2.04, 10, 'bnb'),
  ('2006-01-01', 2.21, 10, 'bnb'),
  ('2006-07-01', 2.69, 10, 'bnb'),
  ('2007-01-01', 3.43, 10, 'bnb'),
  ('2007-07-01', 4.01, 10, 'bnb'),
  ('2008-01-01', 4.68, 10, 'bnb'),
  ('2008-07-01', 5.06, 10, 'bnb'),
  ('2009-01-01', 5.17, 10, 'bnb'),
  ('2009-07-01', 2.24, 10, 'bnb'),
  ('2010-01-01', 0.39, 10, 'bnb'),
  ('2010-07-01', 0.18, 10, 'bnb'),
  ('2011-01-01', 0.18, 10, 'bnb'),
  ('2011-07-01', 0.17, 10, 'bnb'),
  ('2012-01-01', 0.22, 10, 'bnb'),
  ('2012-07-01', 0.16, 10, 'bnb'),
  ('2013-01-01', 0.03, 10, 'bnb'),
  ('2013-07-01', 0.02, 10, 'bnb'),
  ('2014-01-01', 0.02, 10, 'bnb'),
  ('2014-07-01', 0.03, 10, 'bnb'),
  ('2015-01-01', 0.01, 10, 'bnb'),
  ('2015-07-01', 0.02, 10, 'bnb'),
  ('2016-01-01', 0.01, 10, 'bnb'),
  ('2016-07-01', 0.00, 10, 'bnb'),
  ('2017-01-01', 0.00, 10, 'bnb'),
  ('2017-07-01', 0.00, 10, 'bnb'),
  ('2018-01-01', 0.00, 10, 'bnb'),
  ('2018-07-01', 0.00, 10, 'bnb'),
  ('2019-01-01', 0.00, 10, 'bnb'),
  ('2019-07-01', 0.00, 10, 'bnb'),
  ('2020-01-01', 0.00, 10, 'bnb'),
  ('2020-07-01', 0.00, 10, 'bnb'),
  ('2021-01-01', 0.00, 10, 'bnb'),
  ('2021-07-01', 0.00, 10, 'bnb'),
  ('2022-01-01', 0.00, 10, 'bnb'),
  ('2022-07-01', 0.00, 10, 'bnb'),
  ('2023-01-01', 1.42, 10, 'bnb'),
  ('2023-07-01', 3.12, 10, 'bnb'),
  ('2024-01-01', 3.79, 10, 'bnb'),
  ('2024-07-01', 3.63, 10, 'bnb'),
  ('2025-01-01', 2.95, 10, 'bnb'),
  ('2025-07-01', 1.91, 10, 'bnb'),
  ('2026-01-01', 2.15, 8, 'ecb'),
  ('2026-07-01', 2.40, 8, 'ecb');

-- ЕИК of a client (a company). Optional; when set, the Commercial Register is watched for it.
ALTER TABLE app.clients ADD COLUMN eik text CHECK (eik IS NULL OR eik ~ '^\d{9}(\d{4})?$');
CREATE INDEX clients_eik_idx ON app.clients (eik) WHERE eik IS NOT NULL;

-- The other parties of a case ("Страни" in the case file): the opposing side, third parties. Staff only.
CREATE TABLE app.case_parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES app.projects(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('opponent', 'third_party', 'other')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 300),
  eik text CHECK (eik IS NULL OR eik ~ '^\d{9}(\d{4})?$'),
  address text CHECK (address IS NULL OR char_length(address) <= 500),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_parties_project_idx ON app.case_parties (project_id);
CREATE INDEX case_parties_eik_idx ON app.case_parties (eik) WHERE eik IS NOT NULL;

-- What the Commercial Register said about a company the last time we looked (public data, shared by all firms).
CREATE TABLE app.registry_companies (
  eik text PRIMARY KEY CHECK (eik ~ '^\d{9}(\d{4})?$'),
  name text,
  legal_form text,
  seat text,
  managers text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'liquidation', 'insolvency', 'deleted', 'unknown')),
  checked_at timestamptz NOT NULL DEFAULT now(),
  changed_on date
);

-- A change in the Commercial Register for a company in one of the firm's cases. One per firm, company, kind and day.
CREATE TABLE app.registry_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  eik text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('insolvency', 'liquidation', 'deleted', 'managers', 'name', 'seat', 'other')),
  summary text NOT NULL,
  registry_date date NOT NULL,
  project_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, eik, kind, registry_date)
);
CREATE INDEX registry_alerts_org_idx ON app.registry_alerts (organization_id, created_at DESC);

-- Daily files of the Commercial Register read from data.egov.bg, so each day is read once.
CREATE TABLE app.registry_feed_days (
  day date PRIMARY KEY,
  resource_uri text NOT NULL,
  records integer NOT NULL DEFAULT 0,
  matched integer NOT NULL DEFAULT 0,
  processed_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.legal_interest_rates, app.case_parties, app.registry_companies,
      app.registry_alerts, app.registry_feed_days TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.registry_feed_days;
DROP TABLE app.registry_alerts;
DROP TABLE app.registry_companies;
DROP TABLE app.case_parties;
ALTER TABLE app.clients DROP COLUMN eik;
DROP TABLE app.legal_interest_rates;
