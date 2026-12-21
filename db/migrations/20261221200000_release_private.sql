-- migrate:up

-- A release only for the company that asked: no "Какво ново" slide for the other companies.
ALTER TABLE app.feature_requests ADD COLUMN release_private boolean NOT NULL DEFAULT false;

-- migrate:down

ALTER TABLE app.feature_requests DROP COLUMN release_private;
