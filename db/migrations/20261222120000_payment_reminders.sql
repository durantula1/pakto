-- migrate:up

-- "Напомняне за вноска": days after an unpaid installment (or a law firm's fee) falls due that the client
-- gets one email; 0 = never. Off by default, so no existing client gets a letter nobody asked for.
ALTER TABLE app.organizations ADD COLUMN client_payment_reminder_days integer NOT NULL DEFAULT 0
  CONSTRAINT organizations_client_payment_reminder_days_check CHECK (client_payment_reminder_days BETWEEN 0 AND 30);

-- When the client was last reminded of this installment, by hand or by the daily job.
ALTER TABLE app.payment_installments ADD COLUMN client_reminded_at timestamptz;

-- migrate:down

ALTER TABLE app.payment_installments DROP COLUMN client_reminded_at;
ALTER TABLE app.organizations DROP COLUMN client_payment_reminder_days;
