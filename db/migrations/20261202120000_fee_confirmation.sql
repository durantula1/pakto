-- migrate:up
-- A law firm's fees are plain installments of the case. The client confirms them from the portal:
-- `confirmation_requested_at` is when the firm asked, `client_confirmed_at` when the client said yes.
alter table app.payment_installments
  add column confirmation_requested_at timestamptz,
  add column client_confirmed_at timestamptz;

-- migrate:down
alter table app.payment_installments
  drop column client_confirmed_at,
  drop column confirmation_requested_at;
