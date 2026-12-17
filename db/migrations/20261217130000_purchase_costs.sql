-- migrate:up

-- What the firm pays for a catalog item (internal, never shown to the client) and an optional
-- supplier code for matching a supplier's price list. Both are optional: without a purchase price
-- nothing changes for the firm.
ALTER TABLE app.catalog_items
  ADD COLUMN unit_cost numeric(14,2) CHECK (unit_cost IS NULL OR unit_cost >= 0),
  ADD COLUMN cost_updated_at timestamptz,
  ADD COLUMN code text CHECK (code IS NULL OR char_length(code) BETWEEN 1 AND 60);
CREATE UNIQUE INDEX catalog_items_org_code_uidx ON app.catalog_items (organization_id, lower(code))
  WHERE code IS NOT NULL AND archived_at IS NULL;

-- Which catalog item an offer line came from and what it cost the firm when the line was written.
-- Kept apart from change_order_line_items on purpose: sent lines are frozen and their content hash
-- must not change, while this link is internal and can be added to lines of offers already sent.
CREATE TABLE app.line_item_costs (
  line_item_id bigint PRIMARY KEY REFERENCES app.change_order_line_items(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  catalog_item_id uuid NOT NULL REFERENCES app.catalog_items(id) ON DELETE CASCADE,
  -- Purchase price when the line was linked: the baseline a later price rise is measured from.
  -- Null while the catalog item has no purchase price yet; set when one is first entered.
  unit_cost numeric(14,2) CHECK (unit_cost IS NULL OR unit_cost >= 0),
  -- "Остави я така": the purchase price the firm accepted for this offer; no warning until it rises again.
  acknowledged_cost numeric(14,2) CHECK (acknowledged_cost IS NULL OR acknowledged_cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX line_item_costs_item_idx ON app.line_item_costs (catalog_item_id);
CREATE INDEX line_item_costs_org_idx ON app.line_item_costs (organization_id);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON app.line_item_costs TO pakto_app;
  END IF;
END $$;

-- migrate:down

DROP TABLE app.line_item_costs;
DROP INDEX app.catalog_items_org_code_uidx;
ALTER TABLE app.catalog_items DROP COLUMN unit_cost, DROP COLUMN cost_updated_at, DROP COLUMN code;
