-- migrate:up

-- A case can be stayed (спряно), for example on a motion until a later document is filed.
ALTER TABLE app.case_proceedings DROP CONSTRAINT case_proceedings_status_check;
ALTER TABLE app.case_proceedings
  ADD CONSTRAINT case_proceedings_status_check CHECK (status IN ('pending', 'suspended', 'decided', 'closed'));

-- migrate:down

UPDATE app.case_proceedings SET status = 'pending' WHERE status = 'suspended';
ALTER TABLE app.case_proceedings DROP CONSTRAINT case_proceedings_status_check;
ALTER TABLE app.case_proceedings
  ADD CONSTRAINT case_proceedings_status_check CHECK (status IN ('pending', 'decided', 'closed'));
