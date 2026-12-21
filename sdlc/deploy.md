# Деплой

## Адреса и конфигурация

| Параметр | Значение |
|---|---|
| Репозиторий | `vynogradskyi/<repo>` |
| Ветка публикации | `main` |
| Firebase project / Hosting site | `<project>` (Spark) |
| Рабочий адрес | `https://<project>.web.app` |
| Пользовательский домен | `<tool>.vynogradskyi.com` (CNAME `<tool>` → `<project>.web.app`, GoDaddy) |
| Workflow | `.github/workflows/firebase-hosting.yml` |
| Папка публикации | |

## Разделение доставки platform и инструмента

См. `.kit/rules/platform.md`. Rules, ACL и API выпускаются из `vynogradskyi/platform`.

## Автодеплой изменений кода

## Доступ для CI

| Параметр | Значение |
|---|---|
| Сервисный аккаунт | |
| Роли | `roles/firebasehosting.admin` |
| GitHub Actions secret | `FIREBASE_SERVICE_ACCOUNT_<PROJECT>` |

## Проверка результата и откат
