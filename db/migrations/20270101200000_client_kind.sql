-- migrate:up

-- A law firm's client is a person or a legal entity. NULL: nobody chose, the app works it out from the ЕИК
-- and the name (src/modules/clients/kind.ts).
ALTER TABLE app.clients
  ADD COLUMN kind text,
  ADD CONSTRAINT clients_kind_check CHECK (kind IN ('person', 'company'));

-- migrate:down

ALTER TABLE app.clients
  DROP CONSTRAINT clients_kind_check,
  DROP COLUMN kind;
