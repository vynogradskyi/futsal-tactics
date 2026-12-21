# Инструкции для рабочих сессий проекта

Проект использует общий кит процессов [vynog-ai-sdlc-kit](https://github.com/vynogradskyi/vynog-ai-sdlc-kit), подключённый submodule в `.kit/` (после клонирования: `git submodule update --init`).

Порядок чтения перед любой работой:
1. `sdlc/project.md` — профиль проекта: что это, стек, команды, приватные данные, матрица проверки, выпуск, специфика ролей.
2. `.kit/rules/common.md` — общие правила (документы, kt/, Git и учётка `vynogradskyi`, секреты, выпуск).
3. `sdlc/rules.md` — согласованные решения этого проекта (приоритетнее общих), `sdlc/sdlc.md` — статус, нужные разделы `sdlc/deploy.md`.
4. Перед работой с интерфейсом — `sdlc/design-rules.md`; перед входом/backend — `.kit/rules/platform.md`.

Любое задание ведётся с `kt/<ID>.progress.md` (`kt/README.md`). «Продолжай» → `ai/skills/continue-work/SKILL.md`. Постановка задач — `ai/skills/create-backlog-item/SKILL.md`, реализация — `ai/skills/implement-backlog-task/SKILL.md`. Роли — `ai/agents/`.

Push в `main` запускает production-деплой. GitHub — только `GH_TOKEN="$(gh auth token -u vynogradskyi)" gh …`.

## Ключевые ограничения проекта

<!-- 3–7 строк: самое важное из sdlc/rules.md, что агент обязан помнить всегда. -->
