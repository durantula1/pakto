-- migrate:up

-- The holiday survey used to be closed for good by a stray tap outside the window or Esc. Everyone who closed it
-- that way sees it once more; answers (rating set) are not touched. Closing with the X after this still sticks.
DELETE FROM app.survey_responses WHERE survey = 'holidays-2026' AND rating IS NULL;

-- migrate:down

-- The deleted rows cannot be restored.
SELECT 1;
