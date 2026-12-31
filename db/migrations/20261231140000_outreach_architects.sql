-- migrate:up

-- Second cold email campaign (architects and design firms), added paused: Mitko uploads the list and presses "Пусни"
-- on /app/admin/outreach after the lawyer campaign is done.
INSERT INTO app.outreach_campaigns (slug, name, subject, body, daily_limit) VALUES (
  'arhitekti',
  'Архитекти',
  $subject$Pakto: системата, която улеснява воденето на проекти$subject$,
  $body$Здравейте,

Когато проектите станат няколко, сроковете, задачите и плащанията лесно се разпиляват между Viber, Excel и паметта на хората.

С Pakto ги управлявате лесно, на едно място: виждате докъде е стигнал всеки проект, кой по какво работи днес, кой етап наближава срока си и кое плащане чакате.

А като бонус можете да пращате на клиента оферта или промяна с цена и срок. Той я потвърждава от телефона, без регистрация, с код от имейла си, и остава запис какво е одобрено.

Pakto е в бета и ползването е безплатно. Можете да го пробвате с един Ваш проект: https://pakto.net

Екипът на Pakto
info@pakto.net · pakto.net

Ако не желаете да получавате писма от нас, отговорете с „Не“.
$body$,
  40
);

-- migrate:down

DELETE FROM app.outreach_campaigns WHERE slug = 'arhitekti';
