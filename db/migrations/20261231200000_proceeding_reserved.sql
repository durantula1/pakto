-- migrate:up

-- "Обявено за решаване": the day the court ended the hearings and now owes its decision. The proceeding stays pending.
ALTER TABLE app.case_proceedings ADD COLUMN reserved_on date;

-- Cases already read from ЕПЕП: the last open hearing says so and no judgment has been signed since.
-- The same rule as src/modules/epep/reserved.ts.
UPDATE app.case_proceedings p
SET reserved_on = last.held_on
FROM (
  SELECT DISTINCT ON (h.proceeding_id)
    h.proceeding_id,
    (h.starts_at AT TIME ZONE 'Europe/Sofia')::date AS held_on,
    h.result
  FROM app.epep_hearings h
  WHERE NOT h.is_canceled AND h.hearing_type ~ '^\s*[Оо]ткрит'
  ORDER BY h.proceeding_id, h.starts_at DESC
) last
WHERE last.proceeding_id = p.id
  AND p.status = 'pending'
  AND p.instance IN ('first', 'appeal', 'cassation')
  AND last.result ~ '([Оо]бявено за решаване|^\s*[Сс] решение)'
  AND NOT EXISTS (
    SELECT 1 FROM app.epep_acts a
    WHERE a.proceeding_id = p.id
      AND a.kind ~ '^\s*([Рр]ешение|[Пп]рисъда)'
      AND a.signed_on >= last.held_on
  );

-- migrate:down

ALTER TABLE app.case_proceedings DROP COLUMN reserved_on;
