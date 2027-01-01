-- migrate:up

-- A law firm's fee may have no due date. due_on then holds the day the fee was added, so it still sorts and
-- falls in a period, but the fee is never shown as overdue.
ALTER TABLE app.payment_installments
  ADD COLUMN has_due_date boolean NOT NULL DEFAULT true;

-- Until now a law firm could not choose a date: every fee got the day it was added.
UPDATE app.payment_installments i
SET has_due_date = false
FROM app.organizations o
WHERE o.id = i.organization_id
  AND o.vertical = 'legal'
  AND i.offer_id IS NULL
  AND i.due_on = (i.created_at AT TIME ZONE 'Europe/Sofia')::date;

-- migrate:down

ALTER TABLE app.payment_installments
  DROP COLUMN has_due_date;
