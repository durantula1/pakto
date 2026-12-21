-- migrate:up

-- A new case kind: АНД, administrative-penal case (appeals against penal decrees and fines).
ALTER TABLE app.case_details DROP CONSTRAINT case_details_case_kind_check;
ALTER TABLE app.case_details
  ADD CONSTRAINT case_details_case_kind_check
  CHECK (case_kind IN ('civil', 'commercial', 'administrative', 'admin_penal', 'criminal', 'enforcement', 'advice'));

-- migrate:down

UPDATE app.case_details SET case_kind = 'administrative' WHERE case_kind = 'admin_penal';
ALTER TABLE app.case_details DROP CONSTRAINT case_details_case_kind_check;
ALTER TABLE app.case_details
  ADD CONSTRAINT case_details_case_kind_check
  CHECK (case_kind IN ('civil', 'commercial', 'administrative', 'criminal', 'enforcement', 'advice'));
