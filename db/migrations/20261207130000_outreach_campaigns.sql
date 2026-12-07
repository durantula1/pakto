-- migrate:up

-- Cold email campaigns sent from /app/admin/outreach (only the platform admin). One row per campaign, one row per address.
-- The sender (src/modules/outreach/send.ts) is run every minute by the cron, keeps to the daily limit and the send window,
-- and the mailbox check reads bounces and "Не" replies over IMAP.
CREATE TABLE app.outreach_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  -- paused = nothing is sent; running = sent in the window on working days.
  status text NOT NULL DEFAULT 'paused' CHECK (status IN ('paused', 'running')),
  daily_limit integer NOT NULL DEFAULT 500 CHECK (daily_limit BETWEEN 1 AND 3000),
  -- Hours in Europe/Sofia: sending starts at window_start_hour and stops before window_end_hour.
  window_start_hour integer NOT NULL DEFAULT 9 CHECK (window_start_hour BETWEEN 0 AND 23),
  window_end_hour integer NOT NULL DEFAULT 18 CHECK (window_end_hour BETWEEN 1 AND 24),
  -- Why the sender stopped by itself (bounces over the limit, refused login); NULL when Mitko paused it.
  stop_reason text,
  last_tick_at timestamptz,
  last_check_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.outreach_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES app.outreach_campaigns(id) ON DELETE CASCADE,
  -- Order of sending: the order of the imported list.
  position integer NOT NULL,
  name text NOT NULL DEFAULT '',
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'bounced', 'unsub', 'skipped_invalid')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, email)
);
CREATE INDEX outreach_recipients_next_idx ON app.outreach_recipients (campaign_id, position) WHERE status = 'pending';
CREATE INDEX outreach_recipients_sent_idx ON app.outreach_recipients (campaign_id, sent_at) WHERE sent_at IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'pakto_app') THEN
    GRANT SELECT, INSERT, UPDATE ON app.outreach_campaigns TO pakto_app;
    GRANT SELECT, INSERT, UPDATE ON app.outreach_recipients TO pakto_app;
  END IF;
END
$$;

INSERT INTO app.outreach_campaigns (slug, name, subject, body) VALUES (
  'advokati',
  'Адвокати',
  $subject$Pakto, системата, която улеснява целия процес в кантората$subject$,
  $body$Уважаема госпожо/Уважаеми господине,

Pakto събира на едно място всичко, с което работи кантората Ви: дела, срокове, заседания, клиенти и хонорари. Напомня Ви за важното навреме, а клиентите Ви виждат делото си и не се обаждат с въпроса „докъде стигна?“.

СРОКОВЕТЕ ВИ ЩЕ ВИ ТЪРСЯТ САМИ
- Вписвате заседание или срок и Pakto Ви пише по имейл една седмица и един ден преди него.
- Всяка сутрин в 7:30 получавате кратък имейл: какво Ви чака днес и утре. Преди да отворите кантората, вече знаете деня си.
- „Изчисли срок“: въвеждате началната дата и получавате крайната.

КАЛЕНДАРЪТ Е ТАМ, КЪДЕТО ВЕЧЕ ГЛЕДАТЕ
- Свързвате заседанията и сроковете с Google или Apple календара си с едно натискане. Появяват се в телефона Ви до другите ангажименти и не се въвеждат два пъти.

КЛИЕНТЪТ Е В ТЕЧЕНИЕ, БЕЗ ДА ВИ ЗВЪНИ
- Всеки клиент получава личен линк и вижда само това, което Вие решите да му покажете: делото си, предстоящите заседания и документите по него.
- Качва документи от телефона си, без регистрация и без парола.
- Хонорарът му го изпращате с едно натискане: описание и сума. Клиентът го потвърждава от телефона и потвърждението остава записано. Няма спор какво е уговорено.

ВСИЧКО ПО ДЕЛОТО НА ЕДНО МЯСТО
- Дела, клиенти, производства, документи и срокове, вместо папки, бележки и напомняния на различни места.

Pakto не издава фактури и не заменя счетоводния Ви софтуер. В бета сме и ползването е безплатно, така че можете да го пробвате с едно Ваше дело още днес. → https://pakto.net/advokati

С уважение,
Екипът на Pakto
info@pakto.net · pakto.net

Ако не желаете да получавате писма от нас, отговорете с „Не“.
$body$
);

-- migrate:down

DROP TABLE app.outreach_recipients;
DROP TABLE app.outreach_campaigns;
