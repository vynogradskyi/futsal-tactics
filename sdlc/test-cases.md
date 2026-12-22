# Регрессионные тест-кейсы

Актуализировано: ДД.ММ.ГГГГ, qa-tester. Каждый кейс имеет ID; автотесты называются по тем же ID (`test_TC_…`).

## Как пользоваться

| Когда | Что запустить |
|---|---|
| Перед коммитом и на код-ревью | полный прогон из `project.md` |
| Перед выпуском и после деплоя | ручные кейсы затронутой области + смоук production |
| Автоматически | GitHub Actions перед каждым деплоем |

Все тесты — только на синтетических данных.

### Правила поддержки
1. Задача, меняющая поведение, в том же изменении обновляет кейсы здесь и тесты.
2. Удалять или ослаблять тест без поручения владельца нельзя.
3. Эталоны обновляются только при согласованном изменении поведения; разница показывается в задаче.
4. Новый дефект → сначала воспроизводящий тест, потом исправление.

Обозначения: **E2E** — браузерный тест, **U** — модульный, **M** — вручную.

## 1. Загрузка

## 2. Phase 1 board: QA pass of 22.12.2026 (STORY-001..011, 014..017, 021)

Test IDs are the `AC-Sxxx-n` of `docs/03-qa-review.md`. Some older tests carry a loose number (for example `theme.spec.ts` "AC-S017-2/3" are AC-S017-5 and AC-S017-6 in docs/03); the story result blocks in `backlog.md` list which test covers which criterion. Added by QA in this pass:

| ID | Case | Kind | File |
|---|---|---|---|
| AC-S003-10 | Move threshold boundary: T-1 px returns with "Move too short", T px records one step; Full and Half, five board sizes (12 px floor and 1.5% branch), mouse, finger, Pencil | E2E | `tests/e2e/thresholds.spec.ts` |
| AC-S003-8 | Dragged piece is on top, topmost is picked, the ball stays above both | E2E | `tests/e2e/thresholds.spec.ts` |
| AC-S002-4 | No message calls a group of pieces a team | U | `tests/unit/naming.test.ts` |
| AC-S006-3 | Spoken move announcement in Half names no metre distance (defect found and fixed); Full still does | E2E | `tests/e2e/half.spec.ts` |
| AC-S015-1 | First visit shows Wood, no picture or branding on the board | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S016-3 | Goalkeeper has a badge and an extra ring on all three themes | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S016-4 | A 30-step GIF on Wood, White and Blue is under the 3 MB target | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S017-5 | Theme change during playback keeps position, steps and stored board | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S017-6 | Positions thumbnails follow the viewer's theme | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S011-4 | Two tabs: last writer wins, no corruption, no exception | E2E | `tests/e2e/phase1Qa.spec.ts` |

Open (not automated, kept visible): AC-S001-5 and AC-S016-1 board pixel goldens (need a designer-approved baseline; only the GIF frame has goldens), real iPhone/iPad passes (STORY-122), designer sign-off of Wood, White and Blue.

## Только вручную
