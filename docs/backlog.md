# Backlog

Открытые задачи проекта, зафиксированные в ADR. Здесь — что делать дальше.
Для каждой задачи указан ADR — источник контекста и обоснования.

## Правила

- Каждая строка ссылается на ADR, где задача зафиксирована.
- При закрытии задачи — обновить статус в ADR. Выполненное **не висит в «В работе»**: сервис переезжает в таблицу «Состояние сервисов» со статусом ✅, секция детализации удаляется.
- Статусы сервисов: ✅ — готов, 🚧 — в работе, ⬜ — не начат.
- Статусы этапов: ✅ — завершён, ⬜ — ещё не завершён.
- Задачи «по триггеру» не начинаем до наступления триггера — они здесь как напоминание.

## 📊 Состояние сервисов

| Сервис | Статус | ADR |
|---|---|---|
| Auth | ✅ | [ADR-001](adr/001-profile.md), [ADR-007](adr/007-known-issues.md) |
| Gateway | ✅ | [ADR-009](adr/009-service-dependencies.md) |
| Profiles | ✅ | [ADR-001](adr/001-profile.md) |
| Exercises | ✅ | [ADR-008](adr/008-exercise-lifecycle.md) |
| Habits | ✅ | [ADR-023](adr/023-habits.md) |
| Workouts | ✅ | [ADR-025](adr/025-workouts.md) |
| Leaderboard | ✅ | [ADR-026](adr/026-leaderboard.md) |
| Notification | ⬜ | [ADR-024](adr/024-kafka-notification.md) |

## 🌐 Состояние веб-приложения

| Приложение | Статус | ADR |
|---|---|---|
| Веб-фронтенд | ✅ | [ADR-027](adr/027-web-frontend.md) |

Первая версия включает вход и регистрацию, профиль, привычки, тренировки,
рейтинг и управление справочником упражнений для администратора.

Интерфейс работает в браузере на React, TypeScript и Vite (CSR).
Данные поступают через API Gateway, файлы сайта раздаёт Caddy.
Первая версия опубликована на [домене Solo Leveling](https://sololevelingms.duckdns.org/app/).
Проверены HTTPS, вход и восстановление сессии, профиль, привычки, тренировки,
обновление очков в профиле и рейтинге, а также доступ администратора к справочнику.

## 🚧 В работе

Текущих задач нет.

## ⏭️ Следующее

### Kafka + Notification (ADR-024)

Следующий этап после первой версии веб-фронтенда. План внедрения Kafka и сервиса Notification описан в [ADR-024](adr/024-kafka-notification.md).

## 🟡 Стоит сделать в ближайшее время

Ближайших задач нет.

## 🟢 Низкий / техдолг

| Что | ADR | Комментарий |
|-----|-----|-------------|
| Алерт на `/ready` Gateway | [ADR-017](adr/017-alerting.md) | Нужен отдельный механизм — healthcheck смотрит на `/health` |
| Алерт на возраст S3-дампов | [ADR-014](adr/014-backups-and-dr.md) | Fail-open для S3 не покрыт |
| govulncheck по расписанию | [ADR-012](adr/012-ci-cd-optimization.md) | Отдельный workflow |
| Dependabot / Renovate | [ADR-012](adr/012-ci-cd-optimization.md) | Авто-PR на зависимости |
| Docker logging options | [ADR-018](adr/018-storage-retention.md) | `daemon.json` + перезапуск Docker |
| Rotation SSH на Ed25519 | [ADR-006](adr/006-secrets-management.md), [ADR-021](adr/021-independent-deployment.md) | `appleboy/ssh-action` уже обновлён |

## 🟡 После недели наблюдений за CB/Retry

| Что | ADR | Комментарий |
|-----|-----|-------------|
| Алерты `CircuitBreakerOpen`, `HighRetryRate` | [ADR-020](adr/020-circuit-breaker-and-retry.md) | Нужна статистика порогов |
| Скорректировать дефолты CB | [ADR-020](adr/020-circuit-breaker-and-retry.md) | `CBMinRequests`, `CBErrorRate` |

## ⏳ Ждёт триггера (не начинать сейчас)

| Что | ADR | Триггер |
|-----|-----|---------|
| Bulkheads (семафор на downstream) | [ADR-019](adr/019-microservices-evolution.md), [ADR-020](adr/020-circuit-breaker-and-retry.md) | Реальная нагрузка / инцидент «Gateway упал от затора» |
| Обработка сбоев зависимостей для остальных маршрутов Gateway | [ADR-019](adr/019-microservices-evolution.md) | Требования конкретного экрана к поведению при недоступности зависимости |
| Auto-rollback (Level 2) | [ADR-012](adr/012-ci-cd-optimization.md) | Дежурный / SLA / болезненный ручной откат |
| Запускать полный Postman E2E в CI перед деплоем на изолированном Compose-стеке. Сохранить короткий smoke после деплоя. | [ADR-012](adr/012-ci-cd-optimization.md) | Ручной прогон регулярно пропускается или регрессию в сквозном сценарии обнаружили уже после деплоя. |
| Улучшить кеширование Docker-сборки. Сузить контекст `COPY . .`, чтобы правки конфигов и документации не сбрасывали кеш `go build`. Если компиляция всё ещё занимает заметное время, добавить кеш компилятора Go. | [ADR-012](adr/012-ci-cd-optimization.md) | Логи `Build & Push` показывают, что изменения без правок Go-кода регулярно приводят к долгой повторной компиляции. |
| Event bus + Outbox + Saga | [ADR-019](adr/019-microservices-evolution.md) | Cross-service запись в две БД / projections (Leaderboard) |
| Distributed tracing | [ADR-019](adr/019-microservices-evolution.md) | 5+ сервисов или fan-out (1 запрос → 3+ downstream) |
| Несколько хостов / k8s / managed БД | [ADR-019](adr/019-microservices-evolution.md) | Реальная нагрузка, сервисов > 10 |
| mTLS + `GRPC_CLIENT_TLS_MODE=verify` | [ADR-016](adr/016-network-security.md) | Выход из одной docker-сети / внешний gRPC-потребитель |
| Статический анализ импортов `pkg/**` | [ADR-021](adr/021-independent-deployment.md) | Если `pkg/**` начнёт меняться часто |
| Blue-green / canary | [ADR-012](adr/012-ci-cd-optimization.md), [ADR-021](adr/021-independent-deployment.md) | Появление SLA |
| RS256 + JWKS вместо HS256 | [ADR-004](adr/004-microservices-patterns.md) | Второй потребитель JWT / требование не раздавать общий секрет / Auth стал bottleneck валидации |

## Что НЕ делаем (явно зафиксировано)

| Что | ADR |
|-----|-----|
| k8s, Service mesh | [ADR-019](adr/019-microservices-evolution.md) |
| Микросервис на каждый CRUD | [ADR-019](adr/019-microservices-evolution.md) |
| Event sourcing / CQRS | [ADR-004](adr/004-microservices-patterns.md) |
| Distributed-транзакции между сервисами | [ADR-003](adr/003-transactions.md) |
| Автоматический инкремент semver | [ADR-021](adr/021-independent-deployment.md) |
| Per-service версионирование | [ADR-021](adr/021-independent-deployment.md) |
