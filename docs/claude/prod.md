# Достъп до прод (Hostinger VPS srv2036017, IP 187.7.64.36)

- Живата версия `pakto.net` е блокирана от прокси-то на облачния sandbox. Проверката става през Mac-а на Mitko (Remote Control), не от sandbox-а.
- SSH винаги към IP-то, никога към `pakto.net` (Cloudflare не пренася SSH).
- Четене от прод базата: `scripts/prod-query.sh "select ..."` (само един SELECT/WITH, в `BEGIN READ ONLY`). Ако SSH е блокиран от sandbox-а, дай на Mitko точната команда и го остави да я пусне сам. Никога не пиши в прод.
- Готови справки: `scripts/prod-stats.sh` (регистрации, оферти, имейли за 24 ч). Анонимно копие на базата: `pnpm db:pull`.
- Деплой: автоматично при push в `main` (`.github/workflows/deploy.yml`); бекъпи, връщане назад и Cloudflare са в `docs/deployment-notes.md`.
- Миграциите са само напред: връща се образът, не схемата.
