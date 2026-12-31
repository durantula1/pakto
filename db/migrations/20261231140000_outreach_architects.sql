-- migrate:up

-- Second cold email campaign (architects and design firms) with its list. It waits paused and starts by itself once the
-- campaign named in start_after has nothing left to send.
ALTER TABLE app.outreach_campaigns ADD COLUMN start_after text REFERENCES app.outreach_campaigns(slug);

INSERT INTO app.outreach_campaigns (slug, name, subject, body, daily_limit, start_after) VALUES (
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
  40,
  'advokati'
);

INSERT INTO app.outreach_recipients (campaign_id, position, name, email)
SELECT c.id, v.position, v.name, v.email
FROM app.outreach_campaigns c, (VALUES
  (1, 'АТИКА-Р5 ООД', 'atikar5@atikaholding.com'),
  (2, 'Архитектурно ателие 13 ЕООД', 'office@atelie13.com'),
  (3, 'АМАТА И КО ООД', 'office@amata-build.com'),
  (4, 'ПРОЕЛКОМ ООД', 'office@proelcom.eu'),
  (5, 'ФРИБУЛ ЕООД', 'info@fribul.com'),
  (6, 'Бриапроджект ООД', 'office@briaproject.bg'),
  (7, 'ЕС ДЖЕЙ ВИ - ГРУП ООД', 'office@sjv-group.bg'),
  (8, 'С-АРХ-БИЛДИНГ ЕООД', 's-arch@s-arch.eu'),
  (9, '"Проектантско бюро Албена" ООД', 'office@albena-design.com'),
  (10, 'А ПРИОРИ СТУДИО ЕООД', 'office@apriori.bg'),
  (11, 'ИДЕЯ М ЕООД', 'office@idea-m.org'),
  (12, 'Анк Студио ЕООД', 'office@ank-studio.com'),
  (13, 'Архитектурно дизайнерско студио ООД', 'info@adsbg.net'),
  (14, 'Архитектурно студио 30 ЕООД', 'office@arch30.com'),
  (15, 'ПЛОВДИВ (proarcharchitects.com)', 'office@proarcharchitects.com'),
  (16, 'Тектоника-Б ЕООД', 'contact@tectonica-b.com'),
  (17, 'СОНИК МОДУЛ ЕООД', 'a.kanev@sonikmodule.com'),
  (18, '"ДАЕЛ - 2008" ЕООД', 'spasov@dael-2008.bg'),
  (19, '"Ий Кей Джей България Кънсълтинг Енджиниърс"ЕООД', 'office_bg@ekj.bg'),
  (20, '"Проджект Планинг енд Мениджмънт"ООД', 'ppm@ppm.bg'),
  (21, '"Фриготерм СК" ЕООД', 'office@frigotherm.eu'),
  (22, 'АВИ АРХ ЕООД', 'info@avi-arch.com'),
  (23, 'АМИ Студио ЕООД', 'studio@ami.bg'),
  (24, 'АРСТЕН ООД', 'info@arsten-bg.com'),
  (25, 'АТИК СТУДИО СОФИЯ ООД', 'sofia_studio@atticstudio.co'),
  (26, 'ВЕНИ ДИЗАЙН 97 ЕООД', 'office@venydesign.com'),
  (27, 'ВИКСИЗ СТУДИО ЕООД', 'office@vixizstudio.com'),
  (28, 'ВЛАДИМИРОВ – ГЮНЕЛИЕВ АРХИТЕКТИ ООД', 'contact@vgarch.com'),
  (29, 'Вива Проект ЕООД', 'office@viva-project.com'),
  (30, 'ГБС ПРОДЖЕКТ АД', 'v.georgiev@gbs-project.com'),
  (31, 'ГЮС ООД', 'd.smilov@gus-bg.com'),
  (32, 'ДИЗАЙН БИМ', 'studio@dbstudio.eu'),
  (33, 'ЕНЕРГОЕКСПЕРТ АД наследник на СВЕКО ЕНЕРГОПРОЕКТ АД /промяна 08.12.2022/', 'office@sweco.bg'),
  (34, 'ЕРТА КОНСУЛТ ЕООД', 'office@ertaconsult.com'),
  (35, 'ИСИ-АРХ ЕООД', 'office@isiarch.com'),
  (36, 'ИТАЛСТИЛЕ ЕООД', 'office@italstile.eu'),
  (37, 'Корект Проект ООД', 'office@correctproject.com'),
  (38, 'ЛИНК ООД', 'link@link-bg.net'),
  (39, 'МАРКАН ПРОЕКТ ООД', 'office@markan-project.bg'),
  (40, 'Мартен Проджект Къмпани-МРС ЕООД', 'office@studio-mpc.com'),
  (41, 'Мотт МакДоналд (България) ЕООД', 'anton.andonov@mottmac.com'),
  (42, 'НИПРОРУДА АД', 'pbox@niproruda.com'),
  (43, 'Никонсулт ЕООД', 'office@niconsult-bg.com'),
  (44, 'Паралакс Студио ЕООД', 'office@parallax-studio.com'),
  (45, 'Плот Експрес ЕООД', 'info@plotexpress.net'),
  (46, 'СИТИСКЕЙП ЕООД', 'office@cityscape.bg'),
  (47, 'СС студио – арх.Спас Смиленов ЕООД', 'spas@smilenov.eu'),
  (48, 'Сребрева Архитекти ЕООД', 'office@srebreva-architects.com'),
  (49, 'ТРИАКСИС ООД', 'office1@3axis.bg'),
  (50, 'Технострой консулт ЕООД', 'teo@daris.info'),
  (51, 'ФАЙН КОНСТРЪКШЪН ЕООД', 'hi@splav.eu'),
  (52, 'ФОР РАЙС ЕООД', 'info@4rays.com'),
  (53, 'ЦИКАЛОВ И АРХИТЕКТИ ЕООД', 'office@tcarch.bg'),
  (54, 'Ар Джи Би ЕООД', 'office@paktiawal.com'),
  (55, 'Сай Моуд ООД', 'info@sci-mode.com'),
  (56, 'ВА ООД', 'office@va-studio.bg'),
  (57, 'СЕМИ Дизайн ЕООД', 'office@semidesign.bg'),
  (58, 'Проектантско бюро в областта на инвестиционното проектиране и координиране сгради. (architect-bg.com)', 'studio@architect-bg.com'),
  (59, '"Аргус 91А" ЕООД', 'office@argus91.com'),
  (60, 'ЗЕКА ТРЕЙД ЕООД', 'zornica@tremol.bg'),
  (61, '„СИДИКИ СТРОИТЕЛНИ ИНЖЕНЕРИ“ ООД', 'office@sidiki-structural.com'),
  (62, 'НЕДИЗАЙН ЕООД', 'office@nedesign.eu'),
  (63, 'ИНФРАКОНСТРУКТ ООД', 'office@infraconstruct.eu'),
  (64, '"ЕЛЕКТРИКПЛАН" ООД', 'office@electricplan.bg'),
  (65, 'ЗЕНИТ-ХИДРО ООД', 'office@zhydro.com'),
  (66, '"Алемент" ООД', 'electrical@alement.eu'),
  (67, '"Би енд Джей Груп" ЕООД', 'office@bjgroup.eu'),
  (68, '"Комплексни Системи и Технологии" ООД', 'contact@systman.com'),
  (69, 'А4 ТВОРЧЕСКИ КОЛЕКТИВ ООД', 'office@a4invent.com'),
  (70, 'АВЕГА ИНЖЕНЕРИНГ ЕООД', 'office@avega.bg'),
  (71, 'БАЛМЕР ИНЖЕНЕРИНГ ООД', 'office@balmer-bg.com'),
  (72, 'В.И. ПЛАН ЕООД', 'info@vplan.eu'),
  (73, 'Джи Ди Кей Мениджмънт ЕООД', 'dedov@gdk.bg'),
  (74, 'Дизайн Студио Александър', 'alex.nedev@alexanderlion.com'),
  (75, 'ЕЛДИЗАЙН', 'office@eldesign.bg'),
  (76, 'ИНЖЕНЕРИК ЕООД', 'ivankolev@engineerik.com'),
  (77, 'Инженерно проектиране (smartmep.bg)', 'office@smartmep.bg'),
  (78, 'ЙОДА ООД', 'office@yoda-bg.com'),
  (79, 'КОМКОНТРОЛ ЕООД', 'office@komkontrol.com'),
  (80, 'МАБ Проект ООД', 'office@mabdesign.bg'),
  (81, 'ПЛАН 31 СГЛОБЯЕМИ КОНСТРУКЦИИ ООД', 'mk2@plan31bg.com'),
  (82, 'РЕКО-ИНЖЕНЕРИНГ ЕООД', 'reco@recoengineering.eu'),
  (83, 'СИ ЕС ЕС Проджект ЕООД', 'office@cssproject.eu'),
  (84, 'ТАНЕВ И ПАРТНЬОРИ ЕООД', 'office@tpltd-bg.com'),
  (85, 'Термосервиз ООД', 'office@termoservice.bg'),
  (86, '„Ти ен Пи инженеринг“ ООД', 'kracheva@tip-eng.com'),
  (87, 'ЕЛКОН СИСТЕМС ЕООД', 'galia@vanchev.com')
) AS v(position, name, email)
WHERE c.slug = 'arhitekti';

-- migrate:down

DELETE FROM app.outreach_campaigns WHERE slug = 'arhitekti';
ALTER TABLE app.outreach_campaigns DROP COLUMN start_after;
