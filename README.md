
# Orange Team Microservices

Монорепозиторий с микросервисами на Go, построенными по чистой архитектуре и DDD.

## Содержание

- [Требования](#требования)
  - [Установка Task](#установка-task)
  - [Установка grpcurl](#установка-grpcurl)
- [Быстрый старт](#быстрый-старт)
- [Веб-фронтенд](#веб-фронтенд)
  - [Разработка через Vite](#разработка-через-vite)
  - [Локальная проверка через Caddy](#локальная-проверка-через-caddy)
- [Структура проекта](#структура-проекта)
- [Полная архитектура микросервисного приложения](#полная-архитектура-микросервисного-приложения)
  - [Что реализовано сейчас](#что-реализовано-сейчас)
  - [Целевая архитектура](#целевая-архитектура)
- [Инфраструктурные компоненты](#инфраструктурные-компоненты)
- [Сводная таблица портов](#сводная-таблица-портов)
  - [Логика смещения портов](#логика-смещения-портов)
- [Разработка](#разработка)
  - [Локальный запуск (без Docker)](#локальный-запуск-без-docker)
  - [Важно: команда `task docker-down-v`](#важно-команда-task-docker-down-v)
  - [Управление зависимостями (vendor)](#управление-зависимостями-vendor)
- [Сервисы](#сервисы)
  - [Auth (аутентификация)](#auth-аутентификация)
  - [Profiles (профили пользователей)](#profiles-профили-пользователей)
  - [Exercises (упражнения)](#exercises-упражнения)
  - [Habits (трекер привычек)](#habits-трекер-привычек)
  - [Workouts (тренировки)](#workouts-тренировки)
  - [Leaderboard (рейтинг)](#leaderboard-рейтинг)
  - [Gateway (API Gateway)](#gateway-api-gateway)
    - [OpenAPI-контракт Gateway](#openapi-контракт-gateway)
  - [Refresh tokens flow](#refresh-tokens-flow)
  - [Rate Limiting flow](#rate-limiting-flow)
  - [RBAC flow](#rbac-flow)
- [HTTPS](#https)
- [Сетевая безопасность](#сетевая-безопасность)
- [CI/CD и деплой](#cicd-и-деплой)
  - [Деплой фронтенда](#деплой-фронтенда)
  - [Откат фронтенда](#откат-фронтенда)
  - [Выпуск релиза](#выпуск-релиза)
- [Мониторинг и логирование](#мониторинг-и-логирование)
- [Бэкапы](#бэкапы)
- [Тестирование](#тестирование)
  - [Postman-коллекции](#postman-коллекции)
  - [Браузерные тесты фронтенда](#браузерные-тесты-фронтенда)
- [Управление миграциями](#управление-миграциями)
- [Переменные окружения](#переменные-окружения)
- [Architecture Decision Records](#architecture-decision-records)
- [Открытые задачи](docs/backlog.md)

## Требования

- **Go** 1.26.7 или выше
- **Docker** 24.0 или выше
- **Docker Compose** v2.24 или выше (плагин `docker compose`, а не `docker-compose`). Требуется для `COMPOSE_ENV_FILES`.
- **Task** (для управления задачами)
- **grpcurl** (для тестирования gRPC)
- **Node.js 24 и npm** для разработки и сборки фронтенда (версия указана в [frontend/.nvmrc](frontend/.nvmrc)).

### Установка Task
```bash
go install github.com/go-task/task/v3/cmd/task@latest
```
### Установка grpcurl

**Через Go:**
```bash
go install github.com/fullstorydev/grpcurl/cmd/grpcurl@latest
```

**Через Homebrew (macOS):**
```bash
brew install grpcurl
```

**Через snap (Ubuntu):**
```bash
sudo snap install grpcurl
```

**Бинарник с GitHub:**
```bash
https://github.com/fullstorydev/grpcurl/releases
```


## Быстрый старт

1. Склонируйте репозиторий
```bash
git clone https://github.com/BladeRunner322/orange-team-microservices
cd orange-team-microservices
```
2. Настройте переменные окружения

В проекте **восемь файлов `.env`** — по одному на каждый контекст:

- **Корневой `.env`** — порты для `docker-compose` и Grafana.
- **`services/auth/.env`** — переменные Auth Service.
- **`services/gateway/.env`** — переменные Gateway Service.
- **`services/profiles/.env`** — переменные Profiles Service.
- **`services/exercises/.env`** — переменные Exercises Service.
- **`services/habits/.env`** — переменные Habits Service.
- **`services/workouts/.env`** — переменные Workouts Service.
- **`services/leaderboard/.env`** — переменные Leaderboard Service.

Скопируйте корневой и сервисные шаблоны `.env.example`:

```bash
cp .env.example .env
cp services/auth/.env.example services/auth/.env
cp services/gateway/.env.example services/gateway/.env
cp services/profiles/.env.example services/profiles/.env
cp services/exercises/.env.example services/exercises/.env
cp services/habits/.env.example services/habits/.env
cp services/workouts/.env.example services/workouts/.env
cp services/leaderboard/.env.example services/leaderboard/.env
```

Затем заполните секреты в каждом из них.

**В корневом `.env`:**

- `GRAFANA_PASSWORD` — пароль администратора Grafana (по умолчанию `admin`)
- `DOMAIN` — публичный домен для Caddy (например, `sololevelingms.duckdns.org`). См. [ADR-015](docs/adr/015-https-caddy.md)

**В `services/auth/.env`:**

- `JWT_SECRET` — секретный ключ для JWT (минимум 32 байта). Сгенерировать: `openssl rand -hex 32`
- `POSTGRES_PASSWORD` — пароль для PostgreSQL
- `REDIS_PASSWORD` — пароль для Redis (refresh-токены)

**В `services/gateway/.env`:**

- `AUTH_GRPC_ADDR` — адрес Auth Service (по умолчанию `auth-service:50051`)
- `PROFILES_GRPC_ADDR` — адрес Profiles Service (по умолчанию `profiles-service:50052`)
- `EXERCISES_GRPC_ADDR` — адрес Exercises Service (по умолчанию `exercises-service:50053`)
- `HABITS_GRPC_ADDR` — адрес Habits Service (по умолчанию `habits-service:50054`)
- `WORKOUTS_GRPC_ADDR` — адрес Workouts Service в Docker (`workouts-service:50055`)
- `LEADERBOARD_GRPC_ADDR` — адрес Leaderboard Service в Docker (`leaderboard-service:50056`)
- `GRPC_CLIENT_TLS_MODE` — режим TLS для исходящих gRPC-соединений (`disabled` / `insecure` / `verify`). По умолчанию `insecure` — для self-signed сертификатов в dev/staging.
- `REDIS_PASSWORD` — пароль для Redis (rate limiting, можно тот же или отдельный)
- Для примеров и тестов по локальному HTTP установите `GATEWAY_AUTH_COOKIE_SECURE=false`. Настройки origin для браузера приведены в разделе [«Веб-фронтенд»](#веб-фронтенд).
- `TRUSTED_PROXIES` — CIDR-список доверенных прокси через запятую. **В проде обязательно.** Если пусто, `X-Forwarded-For` игнорируется, и IP клиента берётся из `RemoteAddr` — а там в проде всегда IP Caddy, а не клиента. Следствие: rate limit по IP (`/refresh` — 20/мин) становится общим для всех клиентов сразу. В docker-стеке проекта значение — subnet docker-сети: `docker network inspect orange-team-microservices_default | grep Subnet`, обычно `172.18.0.0/16`. См. [ADR-016](docs/adr/016-network-security.md).

**В `services/profiles/.env`:**

- `POSTGRES_PASSWORD` — пароль для PostgreSQL

**В `services/exercises/.env`:**

- `POSTGRES_PASSWORD` — пароль для PostgreSQL

**В `services/habits/.env`:**

- `POSTGRES_PASSWORD` — пароль для PostgreSQL

**В `services/workouts/.env`:**

- `POSTGRES_PASSWORD` — пароль для PostgreSQL

> ⚠️ Все восемь `.env` добавлены в `.gitignore` и **не коммитятся** в репозиторий. Секреты хранятся только локально.

3. Сгенерируйте TLS-сертификаты для разработки

Auth Service использует gRPC с TLS. Для локальной разработки создайте самоподписанный сертификат одним из способов:

**Через Taskfile (рекомендуется):**
```bash
task gen-certs
```

**Вручную через openssl:**
```bash
mkdir -p certs
openssl req -x509 -newkey rsa:4096 -keyout certs/server.key -out certs/server.crt -days 365 -nodes -subj "/CN=localhost"
```

4. Запустите всё окружение (PostgreSQL + Redis + миграции + сервисы)

```bash
task docker-up
```

Это поднимет:

- PostgreSQL Auth (порт 5432) — для Auth Service
- PostgreSQL Profiles (порт 5433) — для Profiles Service
- PostgreSQL Exercises (порт 5434) — для Exercises Service
- PostgreSQL Habits (порт 5435) — для Habits Service
- PostgreSQL Workouts (порт 5436) — для Workouts Service
- Redis Auth (порт 6379) — для refresh-токенов
- Redis Gateway (порт 6380) — для rate limiting
- Миграции Auth, Profiles, Exercises, Habits и Workouts (создание таблиц)
- Auth-сервис (gRPC, порт 50051)
- Profiles-сервис (gRPC, порт 50052)
- Exercises-сервис (gRPC, порт 50053)
- Habits-сервис (gRPC, порт 50054)
- Workouts-сервис (gRPC, порт 50055)
- Leaderboard-сервис (gRPC, порт 50056), запускается после готовности Workouts
- Gateway-сервис (HTTP, порт 8081)
- Caddy (порты 80 и 443). Для запуска сайта через него сначала [соберите фронтенд](#локальная-проверка-через-caddy).
- Мониторинг (Prometheus, Grafana, Loki, Promtail)

5. Проверьте, что сервисы работают

**Auth (gRPC):**
```bash
grpcurl -insecure localhost:50051 list
```


Ожидаемый ответ Auth:
```bash
auth.AuthService
grpc.reflection.v1.ServerReflection
grpc.reflection.v1alpha.ServerReflection
```

**Profiles (gRPC):**
```bash
grpcurl -insecure localhost:50052 list
```

Ожидаемый ответ Profiles:
```bash
profiles.ProfilesService
grpc.reflection.v1.ServerReflection
grpc.reflection.v1alpha.ServerReflection
```

**Gateway (HTTP):**
```bash
curl http://localhost:8081/health
```

Ожидаемый ответ Gateway: `{"service":"gateway","status":"ok"}`.

**Profiles (HTTP):**
```bash
curl http://localhost:8082/health
curl http://localhost:8082/ready
```

Ожидаемые ответы: `{"service":"profiles","status":"ok"}` и `{"status":"ok","checks":{"postgres":"ok"}}`.

**Exercises (gRPC):**
```bash
grpcurl -insecure localhost:50053 list
```

Ожидаемый ответ Exercises:
```bash
exercises.ExercisesService
grpc.reflection.v1.ServerReflection
grpc.reflection.v1alpha.ServerReflection
```

**Exercises (HTTP):**
```bash
curl http://localhost:8083/health
curl http://localhost:8083/ready
```

Ожидаемые ответы: `{"service":"exercises","status":"ok"}` и `{"status":"ok","checks":{"postgres":"ok"}}`.

6. Протестируйте регистрацию и логин

**Через gRPC (напрямую в Auth):**
```bash
grpcurl -insecure -d '{"email":"test@example.com","password":"password123","full_name":"Test User"}' localhost:50051 auth.AuthService/Register
```
```bash
grpcurl -insecure -d '{"email":"test@example.com","password":"password123"}' localhost:50051 auth.AuthService/Login
```

**Через Gateway (HTTP):**

Если пользователь уже создан в примере с gRPC, переходите сразу к входу.

```bash
curl -X POST http://localhost:8081/register -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123","full_name":"Test User"}'
```

```bash
COOKIE_JAR=$(mktemp)
curl -fsS -X POST http://localhost:8081/login \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Protection: 1" \
  -c "$COOKIE_JAR" \
  -d '{"email":"test@example.com","password":"password123"}'
```

7. Протестируйте обновление токена и logout

Gateway вернул `access_token` и `token_type` в JSON, а `curl` сохранил refresh cookie из `Set-Cookie`. Выполните следующие команды в той же оболочке, чтобы использовать тот же файл cookie.

**Refresh (rotation):**

```bash
curl -fsS -X POST http://localhost:8081/refresh \
  -H "X-CSRF-Protection: 1" \
  -b "$COOKIE_JAR" -c "$COOKIE_JAR"
```

В JSON приходит новый `access_token` с `token_type`. Gateway заменяет refresh cookie, а старый refresh-токен становится недействительным.

**Logout:**

```bash
curl -fsS -X POST http://localhost:8081/logout \
  -H "X-CSRF-Protection: 1" \
  -b "$COOKIE_JAR" -c "$COOKIE_JAR"
```

Ожидаемый ответ — `{"status":"logged out"}`. Gateway отзывает токен и удаляет cookie. После проверки удалите временный файл командой `rm -f -- "$COOKIE_JAR"`.

## Веб-фронтенд

Solo Leveling — приложение на React, TypeScript и Vite. Для обычной разработки используйте Vite. Для проверки готовой сборки и серверных маршрутов запускайте Caddy.

Подготовьте `.env` и сертификаты по [быстрому старту](#быстрый-старт). Для обоих локальных способов запуска используйте следующие настройки в `services/gateway/.env`.

```dotenv
GATEWAY_AUTH_COOKIE_SECURE=false
GATEWAY_AUTH_TRUSTED_ORIGINS=http://localhost:5173,http://localhost
```

`http://localhost:5173` — origin Vite, `http://localhost` — origin локального Caddy. Gateway проверяет их при входе, обновлении сессии и выходе. После изменения `.env` повторите команду запуска стека, чтобы Gateway подхватил настройки. Для сервера используются [отдельные значения](#деплой-фронтенда).

Установите зависимости фронтенда из корня репозитория.

```bash
npm --prefix frontend ci
```

### Разработка через Vite

```bash
task app-up
task frontend:run
```

Откройте <http://localhost:5173/app/>. Vite снимает префикс `/api` и передаёт запросы в Gateway на `127.0.0.1:8081`. При запуске Gateway через `task gateway:run` используйте `GATEWAY_URL=http://127.0.0.1:8091 task frontend:run`.

### Локальная проверка через Caddy

Соберите сайт и запустите стек из корня репозитория.

```bash
npm --prefix frontend run build -- --outDir dist/current
DOMAIN=http://localhost task docker-up
```

Vite записывает готовые файлы в `frontend/dist/current`. Compose подключает `frontend/dist` к Caddy только для чтения. `DOMAIN=http://localhost` задаёт адрес Caddy для этого запуска.

Откройте <http://localhost/app/>, войдите в тестовый аккаунт, затем откройте <http://localhost/app/leaderboard> напрямую и перезагрузите страницу. Должен снова открыться рейтинг с восстановленной сессией.

Из терминала проверьте раздачу HTML и оба варианта URL API.

```bash
curl -fsS http://localhost/app/ | cmp frontend/dist/current/index.html -
curl -fsS http://localhost/app/leaderboard | cmp frontend/dist/current/index.html -
curl -fsS http://localhost/api/health
curl -fsS http://localhost/health
curl -fsS http://localhost/ready
```

При совпадении HTML `cmp` ничего не выводит. Ответы Gateway должны содержать `"status":"ok"`. Postman и `curl` могут по-прежнему обращаться к Gateway напрямую на `http://localhost:8081`. После изменения фронтенда повторите команду сборки. Caddy подхватит обновлённые файлы из тома.

## Структура проекта
```
orange-team-microservices/
├── api/                              # контракты gRPC и HTTP, коллекции Postman
│   ├── auth/
│   │   └── auth.proto
│   ├── profiles/
│   │   └── profiles.proto
│   ├── exercises/
│   │   └── exercises.proto
│   ├── habits/
│   │   └── habits.proto
│   ├── workouts/
│   │   └── workouts.proto
│   ├── leaderboard/
│   │   └── leaderboard.proto
│   ├── openapi/
│   │   └── gateway.json              # сгенерированный контракт HTTP API
│   └── postman/                      # коллекции Postman
│       ├── env.example.json          # шаблон environment (base_url, токены, id)
│       ├── run.sh                    # прогон всех коллекций по порядку
│       ├── setup_collection.json     # Prerequisites: регистрация, логины, токены
│       ├── auth_collection.json      # Auth: refresh, logout, ошибки
│       ├── profiles_collection.json  # Profiles: /users/me
│       ├── exercises_collection.json # Exercises: CRUD + RBAC
│       ├── habits_collection.json    # Habits: CRUD + отметки + стрики
│       ├── workouts_collection.json  # Workouts: тренировки, упражнения и баллы
│       ├── leaderboard_collection.json  # Leaderboard: топы за день, неделю и месяц
│       ├── gateway_manual_collection.json # ручные запросы к Gateway
│       └── rate_limit_collection.json # Rate limiting (самодостаточный)
│
├── frontend/                         # Solo Leveling (React, TypeScript, Vite)
│   ├── .nvmrc                        # версия Node.js
│   ├── index.html                    # точка входа приложения
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.ts                # базовый путь /app/ и прокси /api/
│   ├── playwright.config.ts
│   ├── public/                       # статические файлы
│   ├── src/                          # экраны, маршруты и HTTP-клиент
│   │   └── gateway-api.d.ts          # типы из OpenAPI Gateway
│   ├── tests/                        # браузерные тесты Playwright
│   └── tools/
│       └── openapi/                  # генерация TypeScript-типов
│
├── internal/
│   └── gen/                          # сгенерированный код из proto
│       └── api/
│           ├── auth/                 # auth.pb.go, auth_grpc.pb.go
│           ├── profiles/             # profiles.pb.go, profiles_grpc.pb.go
│           ├── exercises/
│           ├── habits/
│           ├── workouts/
│           └── leaderboard/
│
├── pkg/                              # общие пакеты
│   ├── ctxkeys/                      # ключи context, пропагируемые между сервисами (user_id, role, request_id)
│   ├── grpc/
│   │   ├── client/                   # конструктор gRPC-клиентов (TLS + interceptor)
│   │   ├── interceptors/             # gRPC-интерсепторы (логирование, метрики, recovery, user_id, request_id)
│   │   └── server/                   # конструктор gRPC-сервера (interceptors + TLS + reflection)
│   ├── health/                       # HTTP-хендлеры /health, /ready, /metrics для всех сервисов
│   ├── logger/                       # структурированное логирование (slog)
│   ├── metrics/                      # метрики Prometheus (grpc.go, http.go)
│   ├── nullable/                     # Nullable[T] для patch-полей (Set / Value)
│   ├── pgconfig/                     # конфигурация подключения к PostgreSQL (envconfig)
│   ├── pgerrors/                     # сентинелы и маппинг ошибок PostgreSQL (pgx/pgconn)
│   ├── postgres/                     # пул pgx с таймаутом операций, маппинг ошибок
│   ├── ratelimit/                    # Token Bucket на Redis (rate limiting)
│   └── redis/                        # клиент Redis (refresh tokens, rate limiting)
│
├── services/
│   ├── gateway/                      # ✅ ГОТОВ — API Gateway (HTTP → gRPC прокси)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── application/
│   │   │   │   └── ports/            # интерфейсы клиентов (AuthClientInterface, ProfilesClientInterface)
│   │   │   ├── infrastructure/
│   │   │   │   └── clients/          # gRPC-клиенты сервисов, включая Leaderboard
│   │   │   └── interfaces/
│   │   │       └── http/             # HTTP-слой
│   │   │           ├── handlers/     # хендлеры по подпакетам: auth/, profiles/, exercises/, habits/, workouts/, leaderboard/
│   │   │           ├── middleware/   # аутентификация, RBAC, rate limit, логирование, request_id
│   │   │           └── httputil/     # утилиты (SendJSON, SendError, GrpcErrorToHTTP)
│   │   ├── .env.example              # шаблон переменных Gateway Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   ├── auth/                         # ✅ ГОТОВ — Auth Service (регистрация, логин, валидация JWT)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── domain/               # сущности, value objects, ошибки
│   │   │   ├── application/
│   │   │   │   ├── ports/            # интерфейсы (Repository, TokenManager, RefreshTokenRepository)
│   │   │   │   └── usecases/         # бизнес-логика (Register, Login, ValidateToken, RefreshToken, Logout)
│   │   │   ├── infrastructure/
│   │   │   │   ├── jwt/              # JWT-менеджер (генерация и валидация токенов)
│   │   │   │   ├── postgres_repo/    # реализация репозитория для PostgreSQL
│   │   │   │   └── redis_repo/       # реализация RefreshTokenRepository на Redis
│   │   │   └── interfaces/
│   │   │       └── authgrpc/         # gRPC-сервер (обработчики AuthService)
│   │   ├── migrations/               # SQL-миграции для auth_db
│   │   ├── .env.example              # шаблон переменных Auth Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   ├── profiles/                     # ✅ ГОТОВ — Profiles Service (профили пользователей)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── domain/               # Profile, ProfilePatch, VO (sex, weight, height, birth_date)
│   │   │   ├── application/
│   │   │   │   ├── ports/            # интерфейс Repository
│   │   │   │   └── usecases/         # GetMyProfile, GetProfile, PatchMyProfile, DeleteMyProfile
│   │   │   ├── infrastructure/
│   │   │   │   └── postgres_repo/    # реализация Repository для PostgreSQL
│   │   │   └── interfaces/
│   │   │       └── profilesgrpc/     # gRPC-сервер (обработчики ProfilesService)
│   │   ├── migrations/               # SQL-миграции для profiles_db
│   │   ├── .env.example              # шаблон переменных Profiles Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   ├── exercises/                    # ✅ ГОТОВ — Exercises Service (справочник упражнений)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── domain/               # Exercise, ExercisePatch, VO (name, description, difficulty, type)
│   │   │   ├── application/
│   │   │   │   ├── ports/            # интерфейс Repository
│   │   │   │   └── usecases/         # CreateExercise, GetExercise, GetExercises, PatchExercise, DeleteExercise
│   │   │   ├── infrastructure/
│   │   │   │   └── postgres_repo/    # реализация Repository для PostgreSQL
│   │   │   └── interfaces/
│   │   │       └── exercisesgrpc/    # gRPC-сервер (обработчики ExercisesService)
│   │   ├── migrations/               # SQL-миграции для exercises_db
│   │   ├── .env.example              # шаблон переменных Exercises Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   ├── habits/                       # ✅ ГОТОВ — Habits Service (трекер привычек)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── domain/               # Habit, Completion, VO (name, description, date)
│   │   │   ├── application/
│   │   │   │   ├── ports/            # интерфейсы HabitRepository, CompletionRepository
│   │   │   │   └── usecases/         # 8 usecase (создание, отметки, стрики)
│   │   │   ├── infrastructure/
│   │   │   │   └── postgres_repo/    # реализация репозиториев для PostgreSQL
│   │   │   └── interfaces/
│   │   │       └── habitsgrpc/       # gRPC-сервер (обработчики HabitsService)
│   │   ├── migrations/               # SQL-миграции для habits_db
│   │   ├── .env.example              # шаблон переменных Habits Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   ├── workouts/                     # ✅ ГОТОВ — Workouts Service (тренировки)
│   │   ├── cmd/                      # точка входа (main.go)
│   │   ├── config/                   # конфигурация (envconfig)
│   │   ├── internal/
│   │   │   ├── bootstrap/            # сборка зависимостей приложения
│   │   │   ├── domain/               # Workout, WorkoutExercise, статусы и расчёт баллов
│   │   │   ├── application/
│   │   │   │   ├── ports/            # интерфейсы репозиториев и gRPC-клиентов
│   │   │   │   └── usecases/         # 10 сценариев (тренировки, упражнения, баллы)
│   │   │   ├── infrastructure/
│   │   │   │   ├── clients/          # gRPC-клиенты Profiles и Exercises
│   │   │   │   └── postgres_repo/    # реализация репозиториев для PostgreSQL
│   │   │   └── interfaces/
│   │   │       └── workoutsgrpc/     # gRPC-сервер (обработчики WorkoutsService)
│   │   ├── migrations/               # SQL-миграции для workouts_db
│   │   ├── .env.example              # шаблон переменных Workouts Service
│   │   ├── .env.enc                  # зашифрованный .env (SOPS + age)
│   │   └── Dockerfile
│   │
│   └── leaderboard/                  # ✅ ГОТОВ — Leaderboard Service (рейтинг)
│       ├── cmd/                      # точка входа (main.go)
│       ├── config/                   # конфигурация (envconfig)
│       ├── internal/
│       │   ├── bootstrap/            # сборка зависимостей приложения
│       │   ├── domain/               # периоды, рейтинг и строки рейтинга
│       │   ├── application/
│       │   │   ├── ports/            # порт Workouts и хранилища топов
│       │   │   └── usecases/         # чтение и обновление топов
│       │   ├── infrastructure/
│       │   │   ├── clients/          # gRPC-клиент Workouts
│       │   │   ├── memory_repo/      # снимки топов в памяти
│       │   │   └── worker/           # обновление по расписанию
│       │   └── interfaces/
│       │       └── leaderboardgrpc/ # gRPC-сервер
│       ├── .env.example              # шаблон переменных Leaderboard Service
│       ├── .env.enc                  # зашифрованный .env (SOPS + age)
│       └── Dockerfile
│
├── docs/                             # Документация
│   ├── backlog.md                    # состояние сервисов и открытые задачи
│   └── adr/                          # Architecture Decision Records
│       ├── README.md
│       ├── 001-profile.md
│       ├── 002-user-workout-score.md
│       ├── 003-transactions.md
│       ├── 004-microservices-patterns.md
│       ├── 005-port-allocation.md
│       ├── 006-secrets-management.md
│       ├── 007-known-issues.md
│       ├── 008-exercise-lifecycle.md
│       ├── 009-service-dependencies.md
│       ├── 010-shared-infrastructure-packages.md
│       ├── 011-naming-and-code-style.md
│       ├── 012-ci-cd-optimization.md
│       ├── 013-infrastructure-requirements.md
│       ├── 014-backups-and-dr.md
│       ├── 015-https-caddy.md
│       ├── 016-network-security.md
│       ├── 017-alerting.md
│       ├── 018-storage-retention.md
│       ├── 019-microservices-evolution.md
│       ├── 020-circuit-breaker-and-retry.md
│       ├── 021-independent-deployment.md
│       ├── 022-testing-strategy.md
│       ├── 023-habits.md
│       ├── 024-kafka-notification.md
│       ├── 025-workouts.md
│       ├── 026-leaderboard.md
│       └── 027-web-frontend.md
│
├── scripts/                          # скрипты (бэкапы, вспомогательное)
│   ├── backup-db.sh                  # дамп БД + выгрузка в S3
│   ├── deploy-frontend.sh            # публикация и откат сборки фронтенда
│   ├── rclone.conf.example           # шаблон конфига rclone
│   └── rclone.conf.enc               # зашифрованный rclone.conf (SOPS)
│
├── .env.example                      # шаблон корневого .env (порты, Grafana)
├── .env.enc                          # зашифрованный корневой .env (SOPS + age)
├── .sops.yaml                        # конфиг SOPS (публичный age-ключ)
├── .dockerignore                     # исключения для Docker-контекста
├── .gitignore                        # исключения для Git
├── .github/                          # GitHub Actions
│   └── workflows/
│       ├── ci-cd.yml                 # проверки, деплой сервисов и фронтенда
│       ├── frontend-ci.yml           # типы, сборка и браузерные тесты
│       └── gitleaks.yml              # проверка на утечки секретов
│
├── certs/                            # TLS-сертификаты (в .gitignore)
│   ├── server.crt
│   └── server.key
│
├── vendor/                           # зафиксированные зависимости (go mod vendor)
│
├── coverage/                         # отчёты о покрытии (в .gitignore)
│   ├── coverage.out
│   └── coverage.html
│
├── logs/                             # файлы логов (в .gitignore)
│
├── infra/                            # инфраструктура (docker, monitoring, networking)
│   ├── compose.app.yml               # сервисы приложения (7 + БД + Redis + migrate)
│   ├── compose.infra.yml             # инфраструктура (Caddy, мониторинг, логи)
│   ├── Caddyfile                     # HTTPS, раздача /app/ и прокси в Gateway
│   ├── prometheus.yml                # конфигурация Prometheus
│   ├── alerts.yml                    # правила алертов (Prometheus)
│   ├── alertmanager.yml              # конфигурация Alertmanager (Telegram)
│   ├── loki-config.yml               # конфигурация Loki (retention 30d)
│   └── promtail-config.yml           # конфигурация Promtail
│
├── Taskfile.yml                      # корневые задачи (тесты, docker, секреты)
├── taskfiles/                        # задачи по сервисам
│   ├── auth.yml
│   ├── gateway.yml
│   ├── profiles.yml
│   ├── exercises.yml
│   ├── habits.yml
│   ├── workouts.yml
│   ├── leaderboard.yml
│   └── frontend.yml                  # локальный запуск Vite
├── go.mod
├── go.sum
├── AGENTS.md                         # правила работы Codex в репозитории
└── README.md
```
## Полная архитектура микросервисного приложения

### Что реализовано сейчас

Работают семь сервисов: **Auth**, **Gateway**, **Profiles**, **Exercises**, **Habits**, **Workouts** и **Leaderboard**. Notification запланирован.

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                          КЛИЕНТЫ (Внешние)                                    │
│                    Браузер / Мобильное приложение                             │
└────────────────────────────────┬──────────────────────────────────────────────┘
                                 │ HTTPS (443)
                                 ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                      CADDY  (✅ ГОТОВ)                                        │
│                    (TLS, файлы сайта и reverse proxy)                         │
│                                                                               │
│  • Слушает 80 (redirect) и 443 (HTTPS)                                        │
│  • Автоматический сертификат Let's Encrypt (HTTP-challenge)                   │
│  • Отдаёт сборку Solo Leveling по /app/                                       │
│  • Передаёт запросы API в gateway:8081 внутри Docker-сети                     │
└────────────────────────────────┬──────────────────────────────────────────────┘
                                 │ HTTP (внутри docker-сети)
                                 ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                         API GATEWAY  (✅ ГОТОВ)                               │
│                    (HTTP → gRPC прокси)                                       │
│                                                                               │
│  • Принимает HTTP-запросы от клиентов                                         │
│  • Проверяет JWT через Auth.ValidateToken                                     │
│  • RBAC: читает role из токена, RequireRole("admin") на POST /exercises       │
│  • Rate limiting (Token Bucket на Redis)                                      │
│  • Проксирует публичные запросы в Auth (register/login/refresh/logout)        │
│  • GET /users/me объединяет профиль и балл за тренировки                      │
│  • Проксирует /exercises в Exercises (чтение — user, мутации — admin)         │
│  • Проксирует /habits в Habits (чтение и мутации — user)                      │
│  • Проксирует /workouts в Workouts                                            │
│  • Объединяет топ Leaderboard и имена участников из Auth                     │
│  • Логирует запросы, собирает метрики                                         │
└──────────────┬────────────────────────────────────────────────────────────────┘
               │ gRPC
               ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                       AUTH SERVICE  (✅ ГОТОВ)                                │
│                                                                               │
│  gRPC-методы:                                                                 │
│  • Register, Login, ValidateToken, RefreshToken, Logout                       │
│  • GetAccountName, GetAccountNames                                            │
│                                                                               │
│  • JWT (HS256) с claims: user_id, role (user|admin)                           │
│  • Refresh-токены в Redis с rotation                                          │
│  • RBAC: роль хранится в auth.users, кладётся в токен при логине/refresh      │
│  • БД: auth_db (PostgreSQL) + Redis (refresh)                                 │
│  • Порт: :50051                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────────┐
│                      PROFILES SERVICE  (✅ ГОТОВ)                             │
│                                                                               │
│  gRPC-методы:                                                                 │
│  • GetMyProfile, GetProfile, PatchMyProfile, DeleteMyProfile                  │
│                                                                               │
│  • Владеет профилем пользователя (sex, weight, height, birth_date)            │
│  • Lazy-create: пустая запись создаётся при первом чтении (см. ADR-001)       │
│  • profile_completed = все 4 поля заполнены                                   │
│  • user_id из gRPC metadata (ставит Gateway) или из тела запроса              │
│    для GetProfile (внутренний вызов других сервисов)                          │
│  • БД: profiles_db (PostgreSQL)                                               │
│  • Порт: :50052                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────────┐
│                     EXERCISES SERVICE  (✅ ГОТОВ)                             │
│                                                                               │
│  gRPC-методы:                                                                 │
│  • CreateExercise, GetExercise, GetExercises, PatchExercise, DeleteExercise   │
│                                                                               │
│  • Справочник упражнений (name, description, difficulty, type)                │
│  • type immutable, difficulty — snapshot (ADR-008)                            │
│  • Soft delete через deleted_at, идемпотентный DELETE (ADR-007 F-3)           │
│  • RBAC: чтение — все авторизованные, мутации — admin-only                    │
│  • БД: exercises_db (PostgreSQL)                                              │
│  • Порт: :50053                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────────┐
│                      HABITS SERVICE  (✅ ГОТОВ)                               │
│                                                                               │
│  gRPC-методы:                                                                 │
│  • CreateHabit, GetHabit, GetHabits, PatchHabit, DeleteHabit                  │
│  • CompleteHabit, UncompleteHabit, GetCompletions                             │
│                                                                               │
│  • Личный трекер привычек (ежедневные, без расписаний в MVP)                  │
│  • Стрик вычисляется на лету — не хранится (ADR-023)                          │
│  • Отметки/снятия — только сегодня и до 7 дней назад                          │
│  • Soft delete через deleted_at, идемпотентный DELETE (ADR-007 F-3)           │
│  • БД: habits_db (PostgreSQL)                                                 │
│  • Порт: :50054                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────────┐
│                       WORKOUTS SERVICE  (✅ ГОТОВ)                            │
│                                                                               │
│  gRPC-методы:                                                                 │
│  • CreateWorkout, GetWorkout, GetWorkouts, PatchWorkout, DeleteWorkout        │
│  • CreateWorkoutExercise, GetWorkoutExercises, PatchWorkoutExercise           │
│  • DeleteWorkoutExercise, GetUserScore, GetTopScores                          │
│                                                                               │
│  • Тренировки и упражнения внутри тренировок (ADR-025)                        │
│  • Получает данные профиля и справочника упражнений по gRPC                   │
│  • БД: workouts_db (PostgreSQL)                                               │
│  • Порт: :50055                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────────┐
│                       LEADERBOARD SERVICE  (✅ ГОТОВ)                         │
│                                                                               │
│  • GetDaily, GetWeekly, GetMonthly                                            │
│  • Воркер → Workouts.GetTopScores (gRPC), снимки топов в памяти               │
│  • Порт: :50056                                                               │
│  • HTTP: /health, /ready, /metrics (:8080)                                    │
└───────────────────────────────────────────────────────────────────────────────┘
```

### Целевая архитектура

(Статусы: ✅ — реализован, 📋 — в плане. Описана полная архитектура проекта — то, к чему идём.)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                          КЛИЕНТЫ (Внешние)                                    │
│                    Браузер / Мобильное приложение                             │
└────────────────────────────────┬──────────────────────────────────────────────┘
                                 │ HTTPS (443)
                                 ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                      CADDY  (✅ ГОТОВ)                                        │
│                    (TLS, файлы сайта и reverse proxy)                         │
│                                                                               │
│  • Слушает 80 (redirect) и 443 (HTTPS)                                        │
│  • Автоматический сертификат Let's Encrypt (HTTP-challenge)                   │
│  • Отдаёт сборку Solo Leveling по /app/                                       │
│  • Передаёт запросы API в gateway:8081 внутри Docker-сети                     │
└────────────────────────────────┬──────────────────────────────────────────────┘
                                 │ HTTP (внутри docker-сети)
                                 ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                         API GATEWAY                                           │
│                    (HTTP → gRPC прокси)                                       │
│                                                                               │
│  ✅ Функции:                                                                  │
│  • Принимает HTTP-запросы от клиентов                                         │
│  • Для публичных эндпоинтов (/register, /login, /refresh, /logout)            │
│    → проксирует в Auth                                                        │
│  • Для защищённых эндпоинтов:                                                 │
│    1. Вызывает Auth.ValidateToken() → получает user_id                        │
│    2. Добавляет user_id в gRPC-метаданные                                     │
│    3. Проксирует запрос в нужный сервис                                       │
│  • Преобразует gRPC-ответы в HTTP-ответы                                      │
│  • Circuit Breaker + Retry на gRPC-клиентах (ADR-020)                         │
│  • Собирает метрики (Prometheus)                                              │
│  • Логирует запросы (Loki)                                                    │
│                                                                               │
│  🔀 Маршруты:                                                                 │
│  POST   /register               → Auth.Register                               │
│  POST   /login                  → Auth.Login                                  │
│  POST   /refresh                → Auth.RefreshToken                           │
│  POST   /logout                 → Auth.Logout                                 │
│  GET    /users/me               → Profiles.GetMyProfile                       │
│                                 + Workouts.GetUserScore                       │
│  PATCH  /users/me               → Profiles.PatchMyProfile                     │
│  DELETE /users/me               → Profiles.DeleteMyProfile                    │
│  GET    /exercises              → Exercises.GetExercises                      │
│  POST   /exercises              → Exercises.CreateExercise (admin)            │
│  GET    /habits                 → Habits.GetHabits                            │
│  GET    /habits/{id}            → Habits.GetHabit                             │
│  POST   /habits                 → Habits.CreateHabit                          │
│  PATCH  /habits/{id}            → Habits.PatchHabit                           │
│  DELETE /habits/{id}            → Habits.DeleteHabit                          │
│  POST   /habits/{id}/complete   → Habits.CompleteHabit                        │
│  DELETE /habits/{id}/complete   → Habits.UncompleteHabit                      │
│  GET    /habits/{id}/completions → Habits.GetCompletions                      │
│  GET    /workouts               → Workouts.GetWorkouts                        │
│  GET    /workouts/{id}          → Workouts.GetWorkout                         │
│  POST   /workouts               → Workouts.CreateWorkout                      │
│  PATCH  /workouts/{id}          → Workouts.PatchWorkout                       │
│  DELETE /workouts/{id}          → Workouts.DeleteWorkout                      │
│  POST   /workouts/{id}/exercises → Workouts.CreateWorkoutExercise             │
│  GET    /workouts/{id}/exercises → Workouts.GetWorkoutExercises               │
│  PATCH  /workouts/{id}/exercises/{eid} → Workouts.PatchWorkoutExercise        │
│  DELETE /workouts/{id}/exercises/{eid} → Workouts.DeleteWorkoutExercise       │
│  GET    /leaderboard/daily     → Leaderboard.GetDaily                         │
│  GET    /leaderboard/weekly    → Leaderboard.GetWeekly                        │
│  GET    /leaderboard/monthly   → Leaderboard.GetMonthly                       │
│    Для непустого топа этих маршрутов → Auth.GetAccountNames                   │
└────────────┬──────────────────────────┬──────────────────────────┬────────────┘
             │                          │                          │
             │ gRPC                     │ gRPC                     │ gRPC
             ▼                          ▼                          ▼
┌────────────────────────┐ ┌────────────────────────┐ ┌────────────────────────┐
│   AUTH SERVICE         │ │  PROFILES SERVICE      │ │  EXERCISES SERVICE     │
│   (✅ ГОТОВ)           │ │   (✅ ГОТОВ)           │ │  (✅ ГОТОВ)            │
│                        │ │                        │ │                        │
│  gRPC-методы:          │ │  gRPC-методы:          │ │  gRPC-методы:          │
│  • Register            │ │  • GetMyProfile        │ │  • GetExercises        │
│  • Login               │ │  • GetProfile          │ │  • CreateExercise      │
│  • ValidateToken       │ │  • PatchMyProfile      │ │                        │
│  • RefreshToken        │ │  • DeleteMyProfile     │ │                        │
│  • Logout              │ │                        │ │                        │
│                        │ │                        │ │                        │
│  БД: auth_db + Redis   │ │  БД: profiles_db       │ │  БД: exercises_db      │
│  (PG users, Redis      │ │                        │ │                        │
│   refresh tokens)      │ │                        │ │                        │
│                        │ │                        │ │                        │
│  Порт: :50051          │ │  Порт: :50052          │ │  Порт: :50053          │
└────────────────────────┘ └────────────────────────┘ └────────────────────────┘
             │                          │                          │
             │ gRPC                     │ gRPC                     │ gRPC
             ▼                          ▼                          ▼
┌────────────────────────┐ ┌────────────────────────┐ ┌────────────────────────┐
│   HABITS SERVICE       │ │  WORKOUTS              │ │  LEADERBOARD           │
│   (✅ ГОТОВ)           │ │  SERVICE               │ │  SERVICE               │
│                        │ │  (✅ ГОТОВ)            │ │  (✅ ГОТОВ)            │
│  gRPC-методы:          │ │                        │ │                        │
│  • GetHabits           │ │  gRPC-методы:          │ │  gRPC-методы:          │
│  • GetHabit            │ │  • GetWorkouts         │ │  • GetDaily            │
│  • CreateHabit         │ │  • GetWorkout          │ │  • GetWeekly           │
│  • PatchHabit          │ │  • CreateWorkout       │ │  • GetMonthly          │
│  • DeleteHabit         │ │  • PatchWorkout        │ │                        │
│  • CompleteHabit       │ │  • DeleteWorkout       │ │  Снимки в памяти       │
│  • UncompleteHabit     │ │  • CreateWorkout       │ │  Воркер вызывает       │
│  • GetCompletions      │ │    Exercise            │ │  Workouts по gRPC      │
│                        │ │  • GetWorkout          │ │  GetTopScores          │
│  БД: PostgreSQL        │ │    Exercises           │ │                        │
│  └── habits_db         │ │  • PatchWorkout        │ │                        │
│      ├── habits        │ │    Exercise            │ │  Порт: :50056          │
│      └── habit_        │ │  • DeleteWorkout       │ │                        │
│          completions   │ │    Exercise            │ │                        │
│                        │ │  • GetUserScore        │ │                        │
│  Порт: :50054          │ │  БД: PostgreSQL        │ │                        │
│                        │ │  └── workouts_db       │ │                        │
│                        │ │      └── workouts      │ │                        │
│                        │ │      └── workout_      │ │                        │
│                        │ │          exercises     │ │                        │
│                        │ │  • GetTopScores        │ │                        │
│                        │ │  Порт: :50055          │ │                        │
└────────────────────────┘ └────────────────────────┘ └────────────────────────┘

┌─────────────────────┐    события    ┌────────────────────────┐
│ KAFKA (📋 В ПЛАНЕ)  │ ────────────► │ NOTIFICATION SERVICE   │
└─────────────────────┘               │ (📋 В ПЛАНЕ)           │
                                      └────────────────────────┘
```

## Инфраструктурные компоненты

### Что реализовано сейчас

- **PostgreSQL:** `postgres-auth` (порт 5432) → `auth_db`; `postgres-profiles` (порт 5433) → `profiles_db`; `postgres-exercises` (порт 5434) → `exercises_db`; `postgres-habits` (порт 5435) → `habits_db`; `postgres-workouts` (порт 5436) → `workouts_db`
- **Redis:** `redis-auth` (порт 6379) — refresh-токены; `redis-gateway` (порт 6380) — rate limiting
- **Миграции:** `migrate-auth` → для `auth_db`; `migrate-profiles` → для `profiles_db`; `migrate-exercises` → для `exercises_db`; `migrate-habits` → для `habits_db`; `migrate-workouts` → для `workouts_db`
- **Мониторинг:** Prometheus (9090), Grafana (3000), Alertmanager (9093) — см. [ADR-017](docs/adr/017-alerting.md)
- **Метрики хоста:** node-exporter (9100) — CPU, RAM, диск
- **Логи:** Loki (3100), Promtail (9080), retention 30 дней — см. [ADR-018](docs/adr/018-storage-retention.md)
- **HTTPS:** Caddy (80, 443) — TLS-терминация, раздача `/app/` и проксирование API в Gateway. См. [ADR-015](docs/adr/015-https-caddy.md) и [ADR-027](docs/adr/027-web-frontend.md).
- **Alerting:** Alertmanager → Telegram через Cloudflare WARP (обход блокировки РФ) — см. [ADR-017](docs/adr/017-alerting.md)
- **Сетевая безопасность:** внутренние порты привязаны к `127.0.0.1`, ufw (только 22/80/443), fail2ban на SSH — см. [ADR-016](docs/adr/016-network-security.md)

### План (после реализации остальных сервисов)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                    ИНФРАСТРУКТУРА (Docker Compose)                            │
├───────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  🔷 PostgreSQL Контейнеры:                                                    │
│  ┌──────────────────────────────────────────────────────────────┐             │
│  │  postgres-auth     (порт 5432)  → auth_db                    │             │
│  │  postgres-profiles (порт 5433)  → profiles_db                │             │
│  │  postgres-exercises (порт 5434) → exercises_db               │             │
│  │  postgres-habits   (порт 5435)  → habits_db                  │             │
│  │  postgres-workouts (порт 5436)  → workouts_db                │             │
│  └──────────────────────────────────────────────────────────────┘             │
│                                                                               │
│  🔷 Redis Контейнеры:                                                         │
│  ┌──────────────────────────────────────────────────────────────┐             │
│  │  redis-auth        (порт 6379)  → refresh-токены (Auth)      │             │
│  │  redis-gateway     (порт 6380)  → rate limiting (Gateway)    │             │
│  └──────────────────────────────────────────────────────────────┘             │
│                                                                               │
│  🔷 HTTPS-терминация:                                                         │
│  ┌──────────────────────────────────────────────────────────────┐             │
│  │  Caddy (80, 443) → файлы /app/ и прокси API в Gateway        │             │
│  └──────────────────────────────────────────────────────────────┘             │
│                                                                               │
│  🔷 Мониторинг и логирование:                                                 │
│  ┌──────────────────────────────────────────────────────────────┐             │
│  │  Prometheus (порт 9090)  → сбор метрик                       │             │
│  │  Grafana    (порт 3000)  → визуализация                      │             │
│  │  Loki       (порт 3100)  → хранение логов                    │             │
│  │  Promtail   (порт 9080)  → сбор логов из контейнеров         │             │
│  └──────────────────────────────────────────────────────────────┘             │
│                                                                               │
│  🔷 Миграции:                                                                 │
│  ┌──────────────────────────────────────────────────────────────┐             │
│  │  migrate-auth     → для auth_db                              │             │
│  │  migrate-profiles → для profiles_db                          │             │
│  │  migrate-exercises → для exercises_db                        │             │
│  │  migrate-habits   → для habits_db                            │             │
│  │  migrate-workouts → для workouts_db                          │             │
│  └──────────────────────────────────────────────────────────────┘             │
└───────────────────────────────────────────────────────────────────────────────┘
```

## Сводная таблица портов

| Сервис | Назначение | Протокол | Внутри контейнера (Docker) | Хост (Docker) | Локальная разработка | Примечание |
|--------|------------|----------|----------------------------|---------------|----------------------|------------|
| **Auth** | gRPC | gRPC | `50051` | `50051` | `50061` | Смещение +10 |
| **Auth** | Health / Metrics | HTTP | `8080` | `8080` | `8090` | Смещение +10, переопределяется в `infra/compose.app.yml` |
| **Gateway** | HTTP API | HTTP | `8081` | `8081` | `8091` | Смещение +10 |
| **Profiles** | gRPC | gRPC | `50052` | `50052` | `50062` | Смещение +10 |
| **Profiles** | Health / Ready / Metrics | HTTP | `8080` | `8082` | `8092` | Смещение +10, переопределяется в `infra/compose.app.yml`
| **Exercises** | gRPC | gRPC | `50053` | `50053` | `50063` | Смещение +10 |
| **Exercises** | Health / Ready / Metrics | HTTP | `8080` | `8083` | `8093` | Смещение +10, переопределяется в `infra/compose.app.yml` |
| **Habits** | gRPC | gRPC | `50054` | `50054` | `50064` | Смещение +10 |
| **Habits** | Health / Ready / Metrics | HTTP | `8080` | `8084` | `8094` | Смещение +10, переопределяется в `infra/compose.app.yml` |
| **Workouts** | gRPC | gRPC | `50055` | `50055` | `50065` | Смещение +10 |
| **Workouts** | Health / Ready / Metrics | HTTP | `8080` | `8085` | `8095` | Смещение +10, переопределяется в `infra/compose.app.yml` |
| **Leaderboard** | gRPC | gRPC | `50056` | `50056` | `50066` | Смещение +10 |
| **Leaderboard** | Health / Ready / Metrics | HTTP | `8080` | `8086` | `8096` | Смещение +10, переопределяется в `infra/compose.app.yml` |
| **PostgreSQL (Auth)** | База данных | TCP | `5432` | `5432` | — | Используется через Docker, проброс на хост |
| **PostgreSQL (Profiles)** | База данных | TCP | `5432` | `5433` | — | Используется через Docker, проброс на хост |
| **PostgreSQL (Exercises)** | База данных | TCP | `5432` | `5434` | — | Используется через Docker, проброс на хост | |
| **PostgreSQL (Habits)** | База данных | TCP | `5432` | `5435` | — | Используется через Docker, проброс на хост | |
| **PostgreSQL (Workouts)** | База данных | TCP | `5432` | `5436` | — | Используется через Docker, проброс на хост |
| **Redis Auth** | Refresh-токены | TCP | `6379` | `6379` | — | Только для Auth Service |
| **Redis Gateway** | Rate limiting | TCP | `6379` | `6380` | — | Только для Gateway Service |
| **Prometheus** | Метрики | HTTP | `9090` | `9090` | — | Только в Docker |
| **Grafana** | Визуализация | HTTP | `3000` | `3000` | — | Только в Docker |
| **Loki** | Логи | HTTP | `3100` | `3100` | — | Только в Docker |
| **Caddy** | Сайт и API | HTTPS | `443` | `443` | — | Публичный домен, см. [ADR-015](docs/adr/015-https-caddy.md) |
| **Caddy** | HTTP | HTTP | `80` | `80` | — | Публичный домен перенаправляет на HTTPS. Локально используется HTTP |

### Логика смещения портов

- **Docker** — используются стандартные порты:  
  `50051` (Auth gRPC), `8080` (Auth HTTP), `8081` (Gateway HTTP), `50052` (Profiles gRPC), `8082` (Profiles HTTP), `50053` (Exercises gRPC), `8083` (Exercises HTTP), `50054` (Habits gRPC), `8084` (Habits HTTP), `50055` (Workouts gRPC), `8085` (Workouts HTTP), `50056` (Leaderboard gRPC), `8086` (Leaderboard HTTP).\
  PostgreSQL: `postgres-auth` → `5432`, `postgres-profiles` → `5433`, `postgres-exercises` → `5434`, `postgres-habits` → `5435`, `postgres-workouts` → `5436` (разные порты на хосте, чтобы не конфликтовать).\
  Redis: `redis-auth` → `6379`, `redis-gateway` → `6380` (разные порты на хосте, чтобы не конфликтовать).

- **Локальная разработка** — порты приложений сдвинуты на **+10**:  
  `50061`, `8090`, `8091`, `50062`, `8092`, `50063`, `8093`, `50064`, `8094`, `50065`, `8095`, `50066`, `8096` — чтобы не конфликтовать с запущенными Docker-контейнерами.\
  PostgreSQL и оба Redis для локальной разработки используются из Docker через проброс на `localhost` (`5432`, `5433`, `5434`, `5435`, `5436`, `6379`, `6380`).

- **Gateway** внутри Docker слушает на `8081` и пробрасывается на хост на `8081` — это сделано намеренно, чтобы не конфликтовать с Auth на `8080`.

## Разработка

### Локальный запуск (без Docker)

Для разработки можно запускать сервисы локально. Порты сдвинуты на **+10** относительно Docker, чтобы не конфликтовать с контейнерами (подробнее — в разделе «Сводная таблица портов»).

Каждый `<svc>:run` сам поднимает свои зависимости (PostgreSQL, Redis, прогоняет миграции). Перед запуском один раз сгенерировать сертификаты:

```bash
task gen-certs
```

**Auth Service:**
```bash
task auth:run
```
gRPC `localhost:50061`, HTTP `localhost:8090`.

**Gateway Service:**
```bash
task gateway:run
```
HTTP `localhost:8091`. Для сквозного прогона запусти сервисы, чьи маршруты проверяешь.

**Profiles Service:**
```bash
task profiles:run
```
gRPC `localhost:50062`, HTTP `localhost:8092`.

**Exercises Service:**
```bash
task exercises:run
```
gRPC `localhost:50063`, HTTP `localhost:8093`.

**Habits Service:**
```bash
task habits:run
```
gRPC `localhost:50064`, HTTP `localhost:8094`.

**Workouts Service:**
```bash
task workouts:run
```
gRPC `localhost:50065`, HTTP `localhost:8095`. Для локального запуска Workouts использует Profiles на `localhost:50062` и Exercises на `localhost:50063`.

**Leaderboard Service:**
```bash
task leaderboard:run
```
gRPC `localhost:50066`, HTTP `localhost:8096`. Сначала запусти Workouts на `localhost:50065`. Для Gateway, запущенного на хосте, укажи `LEADERBOARD_GRPC_ADDR=localhost:50066` в его локальном `.env`.

### Важно: команда `task docker-down-v`

Команда `task docker-down-v` **останавливает все контейнеры и удаляет volumes**, включая:

- `pgdata-auth`, `pgdata-profiles` — все данные PostgreSQL (пользователи, профили)
- `redisdata-auth`, `redisdata-gateway` — данные Redis (refresh-токены, rate-limit buckets)
- `grafana-storage` — дашборды и настройки Grafana

После её выполнения база данных будет пустой, и миграции придётся применять заново (`task docker-up` сделает это автоматически).

**Когда использовать:**
- Нужно чистое состояние (например, после смены схемы БД в миграциях).
- Отладка проблем с БД.

**Когда НЕ использовать:**
- Если в БД есть важные данные (они будут безвозвратно удалены).
- Если нужно просто перезапустить сервис — используй `task docker-down` (без `-v`) или `task auth:restart`.

### Управление зависимостями (vendor)

Проект использует `vendor` для ускорения сборки Docker. Все зависимости зафиксированы в папке `vendor`.

Если добавили новую зависимость в `go.mod`:

```bash
go mod tidy
go mod vendor
```

## Сервисы

### Auth (аутентификация)

- Назначение: регистрация, логин, валидация JWT, refresh-токены (с rotation), logout.

- Протокол: gRPC

- gRPC-методы: `Register`, `Login`, `ValidateToken`, `RefreshToken`, `Logout`, `GetAccountName`, `GetAccountNames`

- Порт: 50051

- БД: PostgreSQL (схема auth, таблица users) + Redis (refresh-токены с TTL)

- JWT (HS256) с claims: `user_id`, `role` (`user` | `admin`)

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task auth:run` | Запуск локально с зависимостями (gRPC `50061`, HTTP `8090`) |
  | `task auth:logs` | Просмотр логов Auth |
  | `task auth:psql` | Консоль psql для `auth_db` |
  | `task auth:redis` | Консоль redis-cli для `redis-auth` |
  | `task auth:migrate-create -- <name>` | Создать новую миграцию |

#### Healthcheck и readiness

Auth-сервис предоставляет HTTP-эндпоинты для проверки состояния:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"auth"}` |
| `/ready` | Readiness — PostgreSQL и Redis доступны | `{"status":"ok","checks":{"postgres":"ok","redis":"ok"}}` или `503` |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (Docker) / `8090` (локально)

Проверка:

**Docker:**
```bash
curl http://localhost:8080/health
curl http://localhost:8080/ready
curl http://localhost:8080/metrics
```

**Локально (после `task auth:run`):**
```bash
curl http://localhost:8090/health
curl http://localhost:8090/ready
curl http://localhost:8090/metrics
```

> 💡 `/ready` используется Docker healthcheck'ом (в compose проверяется `/ready`). `/health` — liveness. `/metrics` скрейпится Prometheus.

### Profiles (профили пользователей)

- Назначение: хранение и редактирование профиля пользователя (пол, вес, рост, дата рождения).

- Протокол: gRPC

- gRPC-методы: `GetMyProfile`, `GetProfile`, `PatchMyProfile`, `DeleteMyProfile`

- Порт: 50052

- БД: PostgreSQL (схема profiles, таблица users)

- `user_id`:
  - для `GetMyProfile` / `PatchMyProfile` / `DeleteMyProfile` — из gRPC metadata (ставит Gateway)
  - для `GetProfile` — из тела запроса (внутренний вызов других сервисов)

- **Lazy-create**: пустая запись создаётся при первом чтении профиля (см. [ADR-001](docs/adr/001-profile.md)).

- `profile_completed = true`, если заполнены все 4 поля: `sex`, `weight_kg`, `birth_date`, `height_cm`.

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task profiles:run` | Запуск локально с зависимостями (gRPC `50062`, HTTP `8092`) |
  | `task profiles:logs` | Просмотр логов Profiles |
  | `task profiles:psql` | Консоль psql для `profiles_db` |
  | `task profiles:migrate-create -- <name>` | Создать новую миграцию |

#### Healthcheck и readiness

Profiles предоставляет HTTP-эндпоинты для проверки состояния:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"profiles"}` |
| `/ready` | Readiness — PostgreSQL доступен | `{"status":"ok","checks":{"postgres":"ok"}}` или `503` |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (Docker) / `8092` (локально)

Проверка:

```bash
curl http://localhost:8082/health
curl http://localhost:8082/ready
curl http://localhost:8082/metrics
```

> 💡 `/health` и `/ready` используются Docker healthcheck'ом (в compose проверяется `/ready`). `/metrics` скрейпится Prometheus.

### Exercises (упражнения)

- Назначение: справочник упражнений (название, описание, сложность, тип).

- Протокол: gRPC

- gRPC-методы: `CreateExercise`, `GetExercise`, `GetExercises`, `PatchExercise`, `DeleteExercise`

- Порт: 50053

- БД: PostgreSQL (схема exercises, таблица exercises)

- **Lifecycle** (см. [ADR-008](docs/adr/008-exercise-lifecycle.md)):
  - `type` — immutable, после создания не меняется.
  - `difficulty` — снапшот на момент создания workout_exercise (в Workouts).
  - Workouts возвращает `exercise_id` в списке упражнений тренировки. Получение актуальных `name` и `description` при чтении запланировано в ADR-008.
  - DELETE — soft через `deleted_at`, идемпотентен (см. [ADR-007](docs/adr/007-known-issues.md) F-3).

- **RBAC:**
  - `GET /exercises`, `GET /exercises/{id}` — любой авторизованный.
  - `POST`, `PATCH`, `DELETE` — admin-only.

- **Список** (`GetExercises`) возвращает только активные (`deleted_at IS NULL`).
- **GetExercise(id)** возвращает и удалённые, с флагом `is_deleted`.

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task exercises:run` | Запуск локально с зависимостями (gRPC `50063`, HTTP `8093`) |
  | `task exercises:logs` | Просмотр логов Exercises |
  | `task exercises:psql` | Консоль psql для `exercises_db` |
  | `task exercises:migrate-create -- <name>` | Создать новую миграцию |

#### Healthcheck и readiness

Exercises предоставляет HTTP-эндпоинты для проверки состояния:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"exercises"}` |
| `/ready` | Readiness — PostgreSQL доступен | `{"status":"ok","checks":{"postgres":"ok"}}` или `503` |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (Docker) / `8093` (локально)

Проверка:

```bash
curl http://localhost:8083/health
curl http://localhost:8083/ready
curl http://localhost:8083/metrics
```

> 💡 `/health` и `/ready` используются Docker healthcheck'ом (в compose проверяется `/ready`). `/metrics` скрейпится Prometheus.

### Habits (трекер привычек)

- Назначение: личные ежедневные привычки пользователя, отметки выполнения, стрики.

- Протокол: gRPC

- gRPC-методы: `CreateHabit`, `GetHabit`, `GetHabits`, `PatchHabit`, `DeleteHabit`, `CompleteHabit`, `UncompleteHabit`, `GetCompletions`

- Порт: 50054

- БД: PostgreSQL (схема habits, таблицы `habits` и `habit_completions`)

- **Lifecycle** (см. [ADR-023](docs/adr/023-habits.md)):
  - Ежедневные привычки (без сложных расписаний в MVP).
  - Стрик вычисляется на лету — не хранится.
  - Отметки и снятия — только за сегодня и до 7 дней назад.
  - DELETE — soft через `deleted_at`, идемпотентен.
  - `user_id` приходит из gRPC metadata (ставит Gateway).

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task habits:run` | Запуск локально с зависимостями (gRPC `50064`, HTTP `8094`) |
  | `task habits:logs` | Просмотр логов Habits |
  | `task habits:psql` | Консоль psql для `habits_db` |
  | `task habits:migrate-create -- <name>` | Создать новую миграцию |

#### Healthcheck и readiness

Habits предоставляет HTTP-эндпоинты для проверки состояния:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"habits"}` |
| `/ready` | Readiness — PostgreSQL доступен | `{"status":"ok","checks":{"postgres":"ok"}}` или `503` |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (Docker) / `8094` (локально)

Проверка:

```bash
curl http://localhost:8084/health
curl http://localhost:8084/ready
curl http://localhost:8084/metrics
```

> 💡 `/health` и `/ready` используются Docker healthcheck'ом (в compose проверяется `/ready`). `/metrics` скрейпится Prometheus.

### Workouts (тренировки)

- Назначение: тренировки пользователя, упражнения в тренировке и расчёт баллов.

- Протокол: gRPC

- gRPC-методы: `CreateWorkout`, `GetWorkout`, `GetWorkouts`, `PatchWorkout`, `DeleteWorkout`, `CreateWorkoutExercise`, `GetWorkoutExercises`, `PatchWorkoutExercise`, `DeleteWorkoutExercise`, `GetUserScore`

- Порт: 50055

- БД: PostgreSQL (`workouts_db`, таблицы `workouts` и `workout_exercises`)

- **Lifecycle** (см. [ADR-025](docs/adr/025-workouts.md)):
  - Тренировка создаётся в статусе `planned`, переходы статусов проверяет Workouts.
  - Profiles предоставляет данные для персонального коэффициента, Exercises — тип и сложность упражнения.
  - Gateway передаёт `user_id` в gRPC metadata. `GetUserScore` возвращает суммарный балл для `GET /users/me`.

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task workouts:run` | Запуск локально с PostgreSQL и миграциями (gRPC `50065`, HTTP `8095`) |
  | `task workouts:logs` | Просмотр логов Workouts |
  | `task workouts:psql` | Консоль psql для `workouts_db` |
  | `task workouts:migrate-create -- <name>` | Создать новую миграцию |

#### Healthcheck и readiness

Workouts предоставляет HTTP-эндпоинты для проверки состояния:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"workouts"}` |
| `/ready` | Readiness — проверка PostgreSQL и состояния gRPC-соединений к Profiles и Exercises | HTTP 200 или 503 с результатами проверок |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (в контейнере) / `8085` (на хосте в Docker) / `8095` (локально)

Проверка:

```bash
curl http://localhost:8085/health
curl http://localhost:8085/ready
curl http://localhost:8085/metrics
```

> 💡 Compose проверяет `/ready`. Prometheus собирает метрики через `/metrics`.

### Leaderboard (рейтинг)

- gRPC-методы: `GetDaily`, `GetWeekly`, `GetMonthly`.
- Workouts суммирует очки завершённых тренировок за период. Leaderboard запрашивает топ по gRPC при запуске и затем по расписанию. Снимки хранятся в памяти Leaderboard.
- Периоды считаются в UTC, неделя начинается в понедельник. Пустой рассчитанный топ возвращается с `200 OK` и `"entries": []`. При отсутствии снимка за текущий период Gateway возвращает `503`. См. [ADR-026](docs/adr/026-leaderboard.md).
- При запуске через Compose Leaderboard ждёт готовности Workouts.

| Команда | Назначение |
|---|---|
| `task leaderboard:run` | Локальный запуск с Workouts на `localhost:50065` (gRPC `50066`, HTTP `8096`) |
| `task leaderboard:logs` | Просмотр логов Leaderboard |

| Эндпоинт | Назначение | Ответ |
|---|---|---|
| `/health` | Liveness — процесс жив | HTTP 200 |
| `/ready` | Readiness — готовы снимки трёх текущих периодов | HTTP 200 или 503 с результатами проверок |
| `/metrics` | Prometheus-метрики | text/plain |

**Порт:** `8080` (в контейнере) / `8086` (на хосте в Docker) / `8096` (локально)

### Gateway (API Gateway)

- Назначение: HTTP → gRPC прокси. Единая точка входа для клиентов, централизованная проверка JWT через Auth Service и rate limiting.

- Протокол: HTTP (REST)

- Порт: 8081

- БД: нет (Gateway не хранит данные)

- Зависимости: требует запущенного Auth Service для валидации токенов и Redis (свой инстанс) для rate limiting.

- Rate limiting: Token Bucket на Redis. Лимиты:
  - `/login` — 5 попыток в минуту
  - `/register` — 3 попытки в минуту
  - `/refresh` — 20 попыток в минуту
  - защищённые маршруты — 60 запросов в минуту
  
  При превышении — `429 Too Many Requests` с заголовком `Retry-After: <секунды>`.

- Команды:

  | Команда | Назначение |
  |---------|------------|
  | `task gateway:run` | Запуск локально (HTTP `8091`) |
  | `task gateway:logs` | Просмотр логов Gateway |
  | `task gateway:redis` | Консоль redis-cli для `redis-gateway` |

#### Healthcheck и readiness

Gateway предоставляет три служебных HTTP-эндпоинта:

| Эндпоинт | Назначение | Ответ |
|----------|------------|-------|
| `/health` | Liveness — процесс жив | `{"status":"ok","service":"gateway"}` |
| `/ready` | Readiness — зависимости доступны (Redis + Auth + Profiles + Exercises + Habits) | `{"status":"ok","checks":{"redis":"ok","auth":"ok","profiles":"ok","exercises":"ok","habits":"ok"}}` или `503` |
| `/metrics` | Prometheus-метрики | text/plain |

**Проверка:**

```bash
curl http://localhost:8081/health
curl http://localhost:8081/ready
curl http://localhost:8081/metrics
```

Если любая из зависимостей недоступна, `/ready` вернёт `503`:

```json
{"status":"not_ready","checks":{"redis":"ok","auth":"fail: auth connection state: TransientFailure","profiles":"ok","exercises":"ok","habits":"ok"}}
```

> 💡 `/health` используется Docker healthcheck'ом. `/ready` — для внешнего балансировщика (не направлять трафик в инстанс, пока он не готов).

#### Маршруты

| Метод | Путь | Назначение | Требует access-токен | Роль |
|-------|------|------------|----------------|------|
| POST | `/register` | Регистрация | ❌ | — |
| POST | `/login` | Вход, access-токен в JSON и refresh cookie | ❌ | — |
| POST | `/refresh` | Новый access-токен и ротация refresh cookie | ❌ | — |
| POST | `/logout` | Отзыв refresh-токена и удаление cookie | ❌ | — |
| GET | `/account/me` | Имя текущего аккаунта → Auth.GetAccountName | ✅ | — |
| GET | `/users/me` | Профиль и балл за тренировки → Profiles.GetMyProfile + Workouts.GetUserScore | ✅ | — |
| PATCH | `/users/me` | Обновление профиля → Profiles.PatchMyProfile | ✅ | — |
| DELETE | `/users/me` | Удаление профиля → Profiles.DeleteMyProfile | ✅ | — |
| GET | `/exercises` | Список упражнений → Exercises.GetExercises | ✅ | — |
| GET | `/exercises/{exerciseId}` | Упражнение по ID → Exercises.GetExercise | ✅ | — |
| POST | `/exercises` | Создать упражнение → Exercises.CreateExercise | ✅ | **admin** |
| PATCH | `/exercises/{exerciseId}` | Патч упражнения → Exercises.PatchExercise | ✅ | **admin** |
| DELETE | `/exercises/{exerciseId}` | Soft delete → Exercises.DeleteExercise | ✅ | **admin** |
| GET | `/habits` | Список привычек со стриками → Habits.GetHabits | ✅ | — |
| GET | `/habits/{habitId}` | Привычка по ID → Habits.GetHabit | ✅ | — |
| POST | `/habits` | Создать привычку → Habits.CreateHabit | ✅ | — |
| PATCH | `/habits/{habitId}` | Патч привычки → Habits.PatchHabit | ✅ | — |
| DELETE | `/habits/{habitId}` | Soft delete → Habits.DeleteHabit | ✅ | — |
| POST | `/habits/{habitId}/complete` | Отметить выполнение → Habits.CompleteHabit | ✅ | — |
| DELETE | `/habits/{habitId}/complete` | Снять отметку → Habits.UncompleteHabit | ✅ | — |
| GET | `/habits/{habitId}/completions` | История за период → Habits.GetCompletions | ✅ | — |
| GET | `/workouts` | Список тренировок → Workouts.GetWorkouts | ✅ | — |
| POST | `/workouts` | Создать тренировку → Workouts.CreateWorkout | ✅ | — |
| GET | `/workouts/{workoutId}` | Тренировка по ID → Workouts.GetWorkout | ✅ | — |
| PATCH | `/workouts/{workoutId}` | Обновить тренировку → Workouts.PatchWorkout | ✅ | — |
| DELETE | `/workouts/{workoutId}` | Удалить тренировку → Workouts.DeleteWorkout | ✅ | — |
| POST | `/workouts/{workoutId}/exercises` | Добавить упражнение в тренировку → Workouts.CreateWorkoutExercise | ✅ | — |
| GET | `/workouts/{workoutId}/exercises` | Упражнения тренировки → Workouts.GetWorkoutExercises | ✅ | — |
| PATCH | `/workouts/{workoutId}/exercises/{exerciseId}` | Обновить упражнение → Workouts.PatchWorkoutExercise | ✅ | — |
| DELETE | `/workouts/{workoutId}/exercises/{exerciseId}` | Удалить упражнение → Workouts.DeleteWorkoutExercise | ✅ | — |
| GET | `/leaderboard/daily` | Дневной рейтинг → Leaderboard.GetDaily | ✅ | — |
| GET | `/leaderboard/weekly` | Недельный рейтинг → Leaderboard.GetWeekly | ✅ | — |
| GET | `/leaderboard/monthly` | Месячный рейтинг → Leaderboard.GetMonthly | ✅ | — |

> **Защищённые маршруты** требуют заголовок `Authorization: Bearer <access_token>`, который валидируется через Auth Service.
>
> **`/refresh` и `/logout`** читают `refresh_token` из cookie. Все три маршрута сессии требуют [заголовок CSRF](#http-контракт-сессии).
>
> **`GET /users/me`** параллельно запрашивает профиль в Profiles и балл за тренировки в Workouts. При успешном ответе Workouts возвращаются `workout_score` и `workout_score_available: true`, в том числе при нулевом балле. При ошибке Workouts Gateway возвращает профиль с HTTP 200, `workout_score: 0` и `workout_score_available: false`. При серверной ошибке Profiles запрос возвращает HTTP 503.
>
> Для операций от имени текущего пользователя Gateway берёт `user_id` из JWT и передаёт его через gRPC metadata (`x-user-id`). В маршрутах `PATCH` и `DELETE /workouts/{workoutId}/exercises/{exerciseId}` параметр `exerciseId` — ID записи упражнения внутри тренировки. При добавлении упражнения `exercise_id` в теле запроса — ID упражнения из каталога.

#### HTTP-контракт рейтинга

Маршруты `GET /leaderboard/daily`, `GET /leaderboard/weekly` и `GET /leaderboard/monthly` возвращают JSON одинаковой формы. Границы периода указаны в UTC. Начало входит в период, конец исключён. `updated_at` показывает время обновления снимка рейтинга.

```json
{
  "period_start": "2026-12-10T00:00:00Z",
  "period_end": "2026-12-11T00:00:00Z",
  "updated_at": "2026-12-10T10:29:00Z",
  "entries": [
    {
      "rank": 1,
      "user_id": "da9af6c4-e9be-44d7-8eb3-bb6de362bc51",
      "full_name": "Мария Иванова",
      "score": 1011
    }
  ]
}
```

`full_name` — необязательное поле. Gateway запрашивает имена в Auth одним вызовом для непустого топа. Если имя недоступно, соответствующая строка приходит без `full_name` с сохранением места, `user_id` и очков. При ошибке запроса к Auth готовый топ также возвращается с `200 OK`, без имён.

Пустой рассчитанный топ возвращается с `200 OK` и `"entries": []`. Если снимок рейтинга за выбранный период ещё не готов, Gateway возвращает `503`. Подробности описаны в [ADR-026](docs/adr/026-leaderboard.md).

#### HTTP-контракт сессии

| Маршрут | Запрос | Успешный ответ |
|---|---|---|
| `POST /login` | `email` и `password` в JSON | `200`, `access_token` и `token_type` в JSON, `Set-Cookie` с refresh-токеном |
| `POST /refresh` | Refresh cookie, пустое тело | `200`, новый `access_token` и `token_type` в JSON, `Set-Cookie` с новым refresh-токеном |
| `POST /logout` | Refresh cookie, пустое тело | `200`, `{"status":"logged out"}` и удаление cookie через `Set-Cookie` |
| `GET /account/me` | `Authorization: Bearer <access_token>` | `200`, имя текущего аккаунта в JSON, например `{"full_name":"Мария Иванова"}` |

**Несовместимое изменение.** URL сохранены. После деплоя клиенты должны сохранять refresh-токен из `Set-Cookie` и передавать его только в cookie `refresh_token`. Контракт gRPC Auth сохраняет пару токенов.

Gateway устанавливает `HttpOnly`, `SameSite=Lax` и `Path=/`. На сервере также устанавливается `Secure`. Атрибут `HttpOnly` закрывает доступ из JavaScript. Для защищённых запросов клиент использует access-токен из JSON.

Все три POST-запроса требуют `X-CSRF-Protection: 1`. Если присутствует `Origin`, Gateway сверяет его с `GATEWAY_AUTH_TRUSTED_ORIGINS` и возвращает `403` при несовпадении. Отсутствующий или неверный служебный заголовок также даёт `403`. `curl`, Postman и smoke-тест отправляют служебный заголовок и могут работать без `Origin`.

Фронтенд вызывает `GET /api/account/me` после входа и восстановления сессии, чтобы показать имя и инициал в боковой панели. Gateway определяет пользователя по access-токену и получает имя из Auth. При отсутствующем или недействительном токене маршрут возвращает `401`.

#### OpenAPI-контракт Gateway

Спецификация [OpenAPI 3](api/openapi/gateway.json) описывает HTTP-маршруты,
которые использует веб-приложение. Она генерируется из Swagger-комментариев
обработчиков Gateway и Go DTO.

Для генерации нужны Go, Task, Node.js с `npx` и `jq`. Команда запускается
из корня репозитория.

```bash
task gateway:openapi
```

Команда сохраняет результат в `api/openapi/gateway.json`. Если меняешь
HTTP-контракт, обнови спецификацию в том же PR. CI повторяет генерацию
и проверяет совпадение с файлом в Git.

Для просмотра спецификации в Swagger UI запусти из корня репозитория
следующую команду.

```bash
docker run --rm \
  -p 127.0.0.1:8089:8080 \
  -v "$PWD/api/openapi:/spec:ro" \
  -e SWAGGER_JSON=/spec/gateway.json \
  docker.swagger.io/swaggerapi/swagger-ui
```

Открой <http://127.0.0.1:8089>. Для просмотра спецификации достаточно этого
контейнера. Базовый путь `/api` в контракте рассчитан на прокси веб-приложения.

### Refresh tokens flow

Auth Service выдаёт **пару токенов** при логине:

- **Access token** (JWT, TTL 15 минут) — используется для защищённых запросов.
- **Refresh token** (случайная строка, TTL по умолчанию 30 дней) — хранится в Redis и используется для обновления и завершения сессии.

#### Зачем два токена

Короткий access-токен уменьшает окно атаки: если его украдут, злоумышленник сможет пользоваться им максимум 15 минут. Refresh-токен живёт дольше, но используется редко и всегда **ротируется** (см. ниже).

#### Rotation (ротация)

Каждый раз, когда клиент вызывает `/refresh`, происходит **rotation**:

1. Клиент отправляет старый `refresh_token` в cookie.
2. Auth проверяет, что токен есть в Redis.
3. **Старый refresh удаляется** из Redis.
4. Генерируется **новая пара**: новый access + новый refresh.
5. Новый refresh сохраняется в Redis с TTL из `REFRESH_TOKEN_TTL`.
6. Gateway возвращает access-токен в JSON и заменяет refresh cookie.

Если клиент повторно отправит старый refresh-токен, Gateway вернёт `401`, потому что токена уже нет в Redis. Пустая или отсутствующая cookie также даёт `401`.

#### Logout

`/logout` отзывает refresh-токен в Auth и удаляет cookie через `Set-Cookie` с `Max-Age=0`. Уже выданный access-токен действует до истечения своего TTL, по умолчанию до 15 минут.

#### Когда что использовать

| Сценарий | Что вызывает клиент |
|----------|---------------------|
| Первый вход | `POST /login` |
| Истёк access, нужен новый | `POST /refresh` |
| Пользователь нажал «Выйти» | `POST /logout` |
| Обычный защищённый запрос | Заголовок `Authorization: Bearer <access_token>` |

#### Хранение refresh-токенов в Redis

Ключи в Redis:

```
refresh:<token>          → userID              (TTL = 30 дней)
user:<userID>:tokens     → SET of tokens       (обновляется при каждой ротации)
```

Второй ключ нужен для **revoke all** — когда потребуется разлогинить пользователя из всех сессий (например, при смене пароля). Метод `DeleteAllForUser` уже реализован в репозитории, но пока не вызывается из use case.

### Rate Limiting flow

Gateway защищает публичные эндпоинты от брутфорса и абуза с помощью **rate limiting**. Реализация — **Token Bucket на Redis** с атомарным Lua-скриптом.

#### Что такое Token Bucket

Абстрактное «ведро» с токенами:

- У каждого клиента есть **своё ведро** (определяется ключом).
- В ведре максимум `Burst` токенов.
- За период `Interval` восстанавливается `Rate` токенов (плавно).
- Каждый запрос **списывает 1 токен**.
- Если токенов нет — запрос отклоняется с `429`.

#### Лимиты по эндпоинтам

| Эндпоинт | Rate | Burst | Interval |
|----------|------|-------|----------|
| `POST /login` | 5 | 5 | 1 минута |
| `POST /register` | 3 | 3 | 1 минута |
| `POST /refresh` | 20 | 20 | 1 минута |
| Защищённые маршруты | 60 | 60 | 1 минута |

#### Ключи для лимитов

Чтобы лимит был «умным», ключ формируется по-разному для разных сценариев:

| Эндпоинт | Ключ в Redis | Почему |
|----------|--------------|--------|
| `POST /login` | `rl:login:<ip>:<email>` | Защищаем конкретный аккаунт от брутфорса с конкретного IP |
| `POST /register` | `rl:register:<ip>:<email>` | Не даём спамить регистрациями с одного IP |
| `POST /refresh` | `rl:refresh:<ip>` | Ограничиваем по IP |
| Защищённые | `rl:api:<user_id>` | Ограничиваем конкретного пользователя |

**Email** извлекается из тела запроса — middleware читает body и **восстанавливает его** обратно, чтобы handler тоже мог его прочитать.

#### Что возвращаем при превышении

```
HTTP/1.1 429 Too Many Requests
Retry-After: 11
Content-Type: application/json

{"error":"rate limit exceeded"}
```

`Retry-After` — стандартный HTTP-заголовок: через сколько секунд восстановится 1 токен.

#### Почему Lua, а не просто Redis-команды

Операция «прочитать токены → пополнить → списать 1 → записать обратно» должна быть **атомарной**. Если делать её через несколько команд `GET`/`SET` — при параллельных запросах возникнет **race condition** (двое одновременно прочитают `tokens = 1` и оба спишут).

Lua-скрипт в Redis выполняется **как единое целое** — Redis не отвлекается на другие команды, пока скрипт не закончится. Это гарантирует корректность при любом количестве инстансов Gateway.

#### Хранение в Redis

Ключи в Redis (`redis-gateway`, отдельный от `redis-auth`):

```
rl:login:<ip>:<email>      → { tokens, last_refill }   (TTL ≈ Interval + 1s)
rl:register:<ip>:<email>   → { tokens, last_refill }
rl:refresh:<ip>            → { tokens, last_refill }
rl:api:<user_id>           → { tokens, last_refill }
```

TTL устанавливается автоматически: если клиент больше не приходит — ключ удаляется, Redis не забивается.

#### Fail-open

Если Redis **недоступен** — middleware **пропускает запрос** и логирует ошибку. Это сделано намеренно: лучше пропустить запрос, чем уронить весь сервис, если Redis упадёт. Такой подход называется **fail-open**.

#### Зависимость от `TRUSTED_PROXIES`

Все ключи, содержащие `<ip>`, зависят от того, что Gateway правильно определяет IP клиента. В проде между клиентом и Gateway стоит Caddy, поэтому `RemoteAddr` в запросе — это IP Caddy, а не клиента. Реальный IP приходит в `X-Forwarded-For`.

Middleware доверяет `XFF` только если `RemoteAddr` входит в `TRUSTED_PROXIES`. Если список пуст, `XFF` игнорируется, и все клиенты для Gateway выглядят как один IP (IP Caddy).

Что это ломает:
- `/refresh` — лимит 20/мин считается по `<ip>`. Без `TRUSTED_PROXIES` это 20 refresh-запросов на весь сервис, а не на клиента.
- `/login` и `/register` — лимит по `<ip>:<email>`. Защита от брутфорса одного аккаунта всё ещё работает (email меняется), но защита по IP-адресу — нет.

**В проде `TRUSTED_PROXIES` должен быть заполнен** (subnet docker-сети проекта). См. [ADR-016](docs/adr/016-network-security.md).

### RBAC flow

Auth кладёт роль пользователя в JWT при логине и refresh. Gateway читает роль из уже провалидированного токена и применяет middleware `RequireRole`.

#### Что такое роль

- Хранится в `auth.users.role` — значения `user` (по умолчанию) и `admin`.
- Валидируется CHECK-констрейнтом на уровне БД.
- Кладётся в JWT claim `role` (помимо `user_id`).

#### Почему роль в токене, а не в БД

- Gateway не ходит в БД на каждый запрос — быстрее.
- Auth не зависит от других сервисов при логине — устойчивее.
- Любой downstream-сервис может локально проверить роль по JWT.
- Это стандартный подход в проде (Auth0, Keycloak, Google IAP).

#### Проверка прав

Gateway применяет middleware `RequireRole("admin")` на админских маршрутах.

| Маршрут | Требует роль |
|---------|--------------|
| `POST /exercises` | `admin` |
| `PATCH /exercises/{exerciseId}` | `admin` |
| `DELETE /exercises/{exerciseId}` | `admin` |

Если роль не подходит — Gateway возвращает `403 Forbidden` **без** проксирования вниз.

Остальные защищённые маршруты требуют просто валидный JWT — роль любая.

#### Смена роли

Роль применяется:

1. **Сразу** при следующем логине.
2. **При следующем refresh** — `RefreshToken.Execute` перечитывает пользователя из БД и берёт актуальную роль.
3. **Максимум через 15 минут** — TTL access-токена (после этого клиент всё равно пойдёт за новым).

Это осознанный компромисс: не ходим в БД на каждый запрос, но роль не «застревает» надолго.

#### Пример

```bash
# 1. Логин — получаем access-токен с role=user
curl -X POST http://localhost:8081/login \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Protection: 1" \
  -d '{"email":"user@example.com","password":"password123"}'

# 2. Пробуем создать упражнение (admin-only)
curl -X POST http://localhost:8081/exercises \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{}'
# → 403 Forbidden {"error":"forbidden"}

# 3. Меняем роль в БД (вручную, для теста)
# docker compose exec postgres-auth psql -U test -d auth_db
#   UPDATE auth.users SET role='admin' WHERE email='user@example.com';

# 4. Перелогиниваемся — получаем новый токен с role=admin
curl -X POST http://localhost:8081/login \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Protection: 1" \
  -d '{"email":"user@example.com","password":"password123"}'

# 5. Повторяем запрос
curl -X POST http://localhost:8081/exercises \
  -H "Authorization: Bearer <новый_access_token>" \
  -H "Content-Type: application/json" \
  -d '{}'
# → 400 Bad Request (RBAC пропустил, пустое тело отклонено при валидации)
```

#### Что дальше

- В проде подпись JWT стоит заменить с HS256 на **RS256** + JWKS, чтобы не раздавать общий секрет по сервисам.
- Роль `admin` назначается вручную через БД (отдельной ручки смены роли пока нет).
- Когда появится больше ролей — расширить `RequireRole("admin", "moderator", ...)`.

## HTTPS

Публичный адрес приложения — **`https://sololevelingms.duckdns.org/app/`**. Caddy принимает HTTPS на этом же домене для сайта и API. См. [ADR-015](docs/adr/015-https-caddy.md) и [ADR-027](docs/adr/027-web-frontend.md).

### Маршруты Caddy

```text
HTTPS :443 → Caddy
  /app/ и /app/assets/*  → готовые файлы из /srv/frontend/current
  /app/leaderboard       → index.html → React открывает рейтинг
  /api/leaderboard/daily → http://gateway:8081/leaderboard/daily
  /health, /ready, /login → http://gateway:8081 с исходным путём

HTTP :80 на публичном домене → Caddy → 308 → HTTPS
```

- Gateway доступен Caddy по HTTP внутри Docker-сети. При запросе к `/api/` Caddy снимает этот префикс. Прежние URL для Postman и `curl` остаются доступны. См. [«Сетевая безопасность»](#сетевая-безопасность).
- **Caddy** сам получает и продлевает сертификаты Let's Encrypt (HTTP-challenge, без плагинов).
- Правила маршрутизации находятся в [infra/Caddyfile](infra/Caddyfile).
- **Сертификаты** хранятся в volume `caddy_data`, переживают перезапуск контейнера.

### Проверка

```bash
# HTTPS + healthcheck
curl https://sololevelingms.duckdns.org/health
# → {"status":"ok","service":"gateway"}

# HTTP → HTTPS редирект
curl -I http://sololevelingms.duckdns.org/health
# → 308 Permanent Redirect

# Логи Caddy (успешная выдача сертификата)
docker logs caddy --tail 50
```

### Переезд на платный домен

15 минут:

1. Купить домен у регистратора.
2. Настроить A-запись на `136.234.4.93`.
3. Обновить `DOMAIN` в корневом `.env.enc` и `GATEWAY_AUTH_TRUSTED_ORIGINS` в `services/gateway/.env.enc`. Для Gateway укажите новый origin со схемой `https://`. См. [порядок обновления окружения](#обновление-env-на-сервере-sops--age).
4. Обновить `BASE_URL` в задаче `smoke-test` в [ci-cd.yml](.github/workflows/ci-cd.yml), затем отправить изменения через PR.

Caddy автоматически выпустит новый сертификат, старый перестанет использоваться.

## Сетевая безопасность

Полностью — в [ADR-016](docs/adr/016-network-security.md). Ниже — что нужно знать при работе с проектом.

### Что открыто снаружи

Только три порта доступны из интернета:

| Порт | Сервис | Назначение |
|---|---|---|
| 22 | SSH | Ручной доступ + CD (`appleboy/ssh-action`) |
| 80 | Caddy | HTTP → HTTPS redirect |
| 443 | Caddy | HTTPS |

**Всё остальное закрыто** — на двух уровнях:

1. **Docker bind.** В `infra/compose.app.yml` внутренние порты привязаны к `127.0.0.1`:
   ```
   ports:
     - "127.0.0.1:${AUTH_GRPC_PORT}:50051"
   ```
   Порт доступен только с самого сервера, снаружи — нет. Caddy — исключение, у него `0.0.0.0:80` и `0.0.0.0:443`.

2. **ufw.** Файрвол дропает всё, кроме 22/80/443:
   ```
   ufw status
   # Status: active
   # 22/tcp  ALLOW
   # 80/tcp  ALLOW
   # 443/tcp ALLOW
   ```

**Двойная защита:** если один слой сломается (баг в Docker, случайная правка compose без `127.0.0.1`), второй закроет.

### fail2ban на SSH

Установлен `fail2ban` с кастомным `/etc/fail2ban/jail.local`:

```
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5

[sshd]
enabled = true
```

**Как работает:** после 5 неудачных SSH-попыток с одного IP — бан на час. Боты, перебирающие пароли, отсекаются. Логи `/var/log/auth.log` чистые.

**Проверить статус:**
```bash
fail2ban-client status sshd
```

Увидишь список забаненных IP (`Banned IP list`). Скорее всего, там будут IP из Ирана/Нидерландов/Китая — это фоновые боты, которые сканируют весь интернет.

**Разбанить вручную (если попал свой IP):**
```bash
fail2ban-client set sshd unbanip <IP>
```

### gRPC между сервисами — `insecure` (осознанно)

Gateway ходит к Auth/Profiles/Exercises с `GRPC_CLIENT_TLS_MODE=insecure`. Сертификаты не проверяются.

**Почему так:**
- Все 4 сервиса в одной docker-сети, gRPC-порты закрыты снаружи.
- MITM возможен только тем, кто уже внутри — то есть уже скомпрометировал систему.
- Переход на `verify` требует нормальных сертификатов с SAN (`auth-service`, `profiles-service`) — это 2–3 часа работы без реальной выгоды сейчас.

**Триггеры для перехода на `verify` + mTLS:**
- Сервисы выйдут из одной docker-сети.
- Появится внешний gRPC-потребитель.
- Compliance/аудит.

Детали — в [ADR-016](docs/adr/016-network-security.md).

### Проверка периметра

С локальной машины (не с сервера):
```bash
nmap -Pn -p 22,80,443,3000,3100,50051,50052,50053,5432,5433,5434,6379,6380,8080,8081,8082,8083,9090 136.234.4.93
```

Ожидаемо: `open` только для 22, 80, 443. Остальные — `filtered`.

### Ручная работа с сервером

Если нужен доступ к внутренним сервисам (посмотреть метрики, зайти в psql):
- **PostgreSQL:** `docker compose exec postgres-auth psql -U test -d auth_db`
- **Redis:** `docker compose exec redis-auth redis-cli -a $REDIS_PASSWORD`
- **Метрики:** `curl http://localhost:8080/metrics` (с самого сервера)
- **Prometheus UI:** через SSH-туннель: `ssh -L 9090:localhost:9090 root@136.234.4.93`, потом `http://localhost:9090` в браузере.

## CI/CD и деплой

Проект использует **GitHub Actions** для проверки, сборки и деплоя бэкенда и фронтенда.

### Требования к серверу

Стек включает 22 постоянно работающих контейнера (7 сервисов приложения, 5×PostgreSQL, 2×Redis,
Prometheus, Alertmanager, node-exporter, Grafana, Loki, Promtail, Caddy и Cloudflare WARP)
и 5 одноразовых контейнеров миграций. Для комфортной работы нужен сервер со следующими
характеристиками:

| Параметр | Минимум | Комфортно |
|----------|---------|-----------|
| **RAM** | 4 ГБ | 8 ГБ |
| **CPU** | 2 vCPU | 2–4 vCPU |
| **Диск** | 60 ГБ SSD | 80+ ГБ SSD/NVMe |

> ⚠️ **На 512 МБ стек не запустится.** Docker daemon, Prometheus,
> Grafana и Loki вместе съедают ~800–1200 МБ. На слабом сервере
> система уходит в swap, OOM killer убивает контейнеры, деплой
> тормозит. Если бюджет ограничен — отключай мониторинг
> (`task monitoring-down`, `task logging-down`), это самая тяжёлая
> часть стека.

**Требуется:** Ubuntu 22.04+ (или другой Linux с ядром 5.x+), Docker 24+,
Docker Compose v2.24+, SSH-доступ для деплоя.

**Проверено на:** Selectel VDS (8 ГБ / 4 vCPU).
Подходит любой VPS с указанными характеристиками.

> 💡 Полная архитектура (7 сервисов, 7 PostgreSQL) потребует **16 ГБ RAM / 4-6 vCPU / 200+ ГБ NVMe**. Подробнее — [ADR-013](docs/adr/013-infrastructure-requirements.md).

### Триггеры

- **Pull Request в `main`** → проверки и сборка в CI.
- **Push в `main`** → CI, затем деплой затронутых сервисов, инфраструктуры или фронтенда (см. [ADR-021](docs/adr/021-independent-deployment.md)).
- **Push тега `v*`** (например, `v0.1.0`) → деплой всех семи сервисов и фронтенда. Образы сервисов получают дополнительный тег релиза.

### CI (Continuous Integration)

При каждом PR выполняются:

- Установка Go.
- Кеширование модулей.
- Проверка актуальности спецификации через `task gateway:openapi`.
- `go test -v ./... -short` — юнит-тесты.
- `go build` для `auth`, `gateway`, `profiles`, `exercises`, `habits`, `workouts` и `leaderboard` — отдельные smoke-тесты сборки.
- `go test -tags=integration -v -timeout=15m ./...` — интеграционные тесты (Testcontainers).

При изменении `frontend/`, `api/openapi/gateway.json` или самого workflow отдельный [Frontend CI](.github/workflows/frontend-ci.yml) проверяет актуальность TypeScript-типов, запускает проверку типов, сборку и [браузерные тесты](#браузерные-тесты-фронтенда).

### CD (Continuous Deployment)

При пуше в `main`:

1. `changed-services` определяет, какие сервисы, инфраструктура и фронтенд изменились. `matrix` содержит список сервисов, для которых нужно собрать Docker-образы. Флаги `infra_changed` и `frontend_changed` включают обновление инфраструктуры и публикацию сайта соответственно.
2. Docker-образы изменённых сервисов собираются параллельно через `matrix`. Изменения в `pkg/**`, `go.mod` или `go.sum` запускают сборку всех семи сервисов. При изменениях только инфраструктуры или фронтенда матрица пуста, и шаг сборки образов пропускается.
3. Образы публикуются в **GitHub Container Registry** с тегами:
   - `:latest` — текущий прод.
   - `:<git-sha>` — точная привязка к коммиту.
   - `:vX.Y.Z` — semver (только при push тега `v*`, см. ADR-021).
4. Если есть изменения для деплоя, GitHub Actions расшифровывает и отправляет серверные `.env`. Для фронтенда он также собирает и отправляет архив. Затем workflow подключается к серверу по SSH и выполняет обновление.
   - Обновление кода (`git pull origin main`).
   - Логин в GHCR.
   - Создание `secrets/bot_token` и `secrets/chat_id` из расшифрованного `.env` для Alertmanager.
   - Валидация `.env` против `.env.example`.
   - Прогон миграций для изменённых сервисов (`docker compose run --rm migrate-<svc>`).
   - `docker compose pull <changed_services>` — только нужные образы.
   - `docker compose up -d --no-build --no-deps <changed_services>` — пересоздание только изменённых сервисов.
   - При изменении `infra/**` или `ci-cd.yml` — пересоздание инфраструктурных контейнеров. Затем workflow ждёт готовности Prometheus, вызывает reload и проверяет появление семи целей приложений.
   - Проверка запущенных сервисов, включая Workouts и Leaderboard. Если контейнер отсутствует или остановлен, workflow выполняет миграцию для сервиса с БД, скачивает образ и запускает сервис.
   - [Публикация сборки фронтенда](#деплой-фронтенда) при `frontend_changed == 'true'`.
5. После успешного деплоя `smoke-test` проверяет `/health`, `/ready` и ответ `401` от `POST /login` с неверными учётными данными и заголовком `X-CSRF-Protection: 1`. При публикации фронтенда он также запрашивает `/app/`, JavaScript из этой страницы и `/api/health`.
6. Запускается `notify` — уведомление в Telegram (успех / провал / «нечего деплоить»).

Используется **Docker layer caching** (`type=gha`) — повторные сборки быстрее в 2-3 раза. Подробнее — [ADR-012](docs/adr/012-ci-cd-optimization.md) и [ADR-021](docs/adr/021-independent-deployment.md).

### Деплой фронтенда

[CI/CD](.github/workflows/ci-cd.yml) собирает фронтенд при изменениях в `frontend/`, `scripts/deploy-frontend.sh` или `ci-cd.yml` в `main`, а также при пуше тега `v*`. В GitHub Actions команда `npm ci` устанавливает зависимости, а `npm run build` создаёт `frontend/dist`. На сервер по SCP приходит архив `frontend-<run-id>-<attempt>.tar.gz` в `frontend/dist/incoming/`.

На сервере [scripts/deploy-frontend.sh](scripts/deploy-frontend.sh) распаковывает сборку в отдельный каталог `frontend/dist/releases/<run-id>-<attempt>/site/`. После проверки `index.html` и каталога `assets/` скрипт атомарно заменяет ссылку `frontend/dist/current`. Compose монтирует её родительский каталог как `/srv/frontend`, поэтому Caddy читает активную сборку по пути `/srv/frontend/current`. Когда меняется только фронтенд, Caddy продолжает работать с тем же томом.

Для публичного сайта в `services/gateway/.env.enc` должны быть зашифрованы настройки Gateway для HTTPS. `DOMAIN` задаётся отдельно в корневом `.env.enc`.

```dotenv
GATEWAY_AUTH_COOKIE_SECURE=true
GATEWAY_AUTH_TRUSTED_ORIGINS=https://sololevelingms.duckdns.org
```

После успешного CD проверьте адреса через публичный домен.

```bash
curl -fsS -o /dev/null https://sololevelingms.duckdns.org/app/
curl -fsS -o /dev/null https://sololevelingms.duckdns.org/app/leaderboard
curl -fsS https://sololevelingms.duckdns.org/api/health
```

Первые две команды должны завершиться успешно. Последняя должна вернуть `"status":"ok"`. Текущую версию можно посмотреть на сервере командой `readlink frontend/dist/current` из корня репозитория.

### Откат фронтенда

Откат доступен после двух успешных публикаций. Выполните эти команды на сервере.

```bash
cd /root/projects/orange-team-microservices
readlink frontend/dist/current
bash scripts/deploy-frontend.sh rollback
readlink frontend/dist/current
```

Последняя команда должна показать каталог предыдущей версии. Скрипт переключает ссылку `current`, а Caddy сразу видит файлы по прежнему пути. Затем повторите проверки `/app/`, `/app/leaderboard` и `/api/health` из раздела [«Деплой фронтенда»](#деплой-фронтенда).

### Секреты GitHub Actions

Для деплоя используются секреты репозитория (Settings → Secrets and variables → Actions):

> 💡 Для релизов semver (`git push origin v0.1.0`) дополнительные секреты не нужны — используются те же `SERVER_*` и `SOPS_AGE_KEY`. См. [ADR-021](docs/adr/021-independent-deployment.md).

| Секрет | Назначение |
|--------|------------|
| `SERVER_HOST` | IP или домен продакшен-сервера |
| `SERVER_USER` | SSH-пользователь (обычно `root`) |
| `SERVER_SSH_KEY` | Приватный SSH-ключ для доступа к серверу |
| `SOPS_AGE_KEY` | Приватный age-ключ для расшифровки `.env.enc` |

`TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` **не дублируются в GitHub Secrets** — расшифровываются из `.env.enc` через `sops --extract` в notify job. См. [ADR-012](docs/adr/012-ci-cd-optimization.md).

### Уведомления о деплое

После деплоя (или провала) в Telegram приходит уведомление:

- `✅ Deploy success` — все job'ы прошли успешно.
- `❌ Deploy failed` — какой-то job упал, в сообщении указан упавший.
- `⏭️ Nothing to deploy` — изменений нет, деплой пропущен.

Уведомление отправляется с GitHub-раннера напрямую в Telegram (без WARP — блокировки на GitHub-раннере нет).

### Проверка после деплоя

После успешного CD проверь на сервере:

**Health (через домен):**

```bash
curl https://sololevelingms.duckdns.org/health   # Gateway
```

Ожидаемо: `{"status":"ok","service":"gateway"}`.

**Health остальных сервисов и Prometheus UI** — внутренние порты привязаны к `127.0.0.1`, снаружи закрыты. Доступ через SSH-туннель:

```bash
ssh -L 9090:localhost:9090 -L 8080:localhost:8080 -L 8082:localhost:8082 -L 8083:localhost:8083 -L 8084:localhost:8084 -L 8085:localhost:8085 root@<SERVER_HOST>
```

Потом в отдельных терминалах или браузере:

- `http://localhost:8080/health` — Auth
- `http://localhost:8082/health` — Profiles
- `http://localhost:8083/health` — Exercises
- `http://localhost:8084/health` — Habits
- `http://localhost:8085/health` — Workouts
- `http://localhost:8086/health` — Leaderboard
- `http://localhost:9090` — Prometheus UI (Status → Targets: `auth`, `gateway`, `profiles`, `exercises`, `habits`, `workouts`, `leaderboard`, `node` — все `UP`)

### Обновление `.env` на сервере (SOPS + age)

Семь файлов `.env` (корневой + по одному на сервис) **не хранятся в git** (в `.gitignore`), но их **зашифрованные версии** (`.env.enc`) коммитятся. CD расшифровывает их при деплое. Никаких `nano` на сервере — все изменения проходят через git, ревью и CI/CD.

**Структура в репозитории:**

```
orange-team-microservices/
├── .env.enc                          # зашифрованный корневой (порты, Grafana)
└── services/
    ├── auth/.env.enc
    ├── gateway/.env.enc
    ├── profiles/.env.enc
    ├── exercises/.env.enc
    ├── habits/.env.enc
    ├── workouts/.env.enc
    └── leaderboard/.env.enc
```

**Как отредактировать переменную:**

1. Локально:
   ```bash
   sops --input-type dotenv services/auth/.env.enc
   ```
   SOPS расшифрует файл, откроет `$EDITOR`, при сохранении зашифрует обратно.
2. Закоммить изменения `.env.enc` и запушь в `main`.
3. CD расшифрует `.env.enc` на раннере и зальёт `.env` на сервер.

**Что делает CD (deploy job):**

1. Устанавливает `sops`, расшифровывает `.env.enc` → `.env` (используя `SOPS_AGE_KEY` из GitHub Secrets).
2. Заливает `.env` на сервер через `scp-action`.
3. Валидирует `.env` против `.env.example` — падает с явной ошибкой, если чего-то не хватает.
4. `docker compose pull` + `up -d --no-build`.

**Ручные команды (для локальной настройки):**

```bash
task sops:encrypt TARGET=all
task sops:decrypt TARGET=all
task sops:encrypt TARGET=gateway
task sops:decrypt TARGET=gateway
```

`TARGET=all` обрабатывает корневой и сервисные `.env`, а также `scripts/rclone.conf`.
Для одного файла укажите имя сервиса, `root` для корневого `.env` или `rclone` для `scripts/rclone.conf`.

> ⚠️ **Приватный age-ключ** хранится в GitHub Secrets (`SOPS_AGE_KEY`) и локально. Если он утечёт — все `.env.enc` скомпрометированы. См. [ADR-006](docs/adr/006-secrets-management.md).

### Выпуск релиза

Теги релизов имеют формат `vX.Y.Z`. Текущую версию проверь по тегам Git, а состав релиза — по изменениям с предыдущего тега.

| Версия | Когда повышать |
|---|---|
| Major | Несовместимое изменение клиентского HTTP- или gRPC-контракта. |
| Minor | Обратно совместимая функциональность, новый сервис или инфраструктурный компонент в проде, завершённый уровень [ADR-019](docs/adr/019-microservices-evolution.md). |
| Patch | Значимый hotfix без изменения контракта, например исправление проблемы безопасности или целостности данных. |

Документация, обычный рефакторинг, мелкие исправления и промежуточные этапы разработки выпускаются в составе следующего релиза.

#### Порядок выпуска

1. Убедись, что изменения в `main`, деплой успешно завершился и smoke-тесты прошли.
2. Сверь версию с существующими тегами и поставь один аннотированный тег на коммит релиза.

   ```bash
   git tag --list 'v*' --sort=-version:refname
   git tag -a vX.Y.Z -m "<короткое описание>"
   git push origin vX.Y.Z
   ```

3. Проверь запуск GitHub Actions по тегу. Workflow публикует образы с тегами `:latest`, `:<sha>` и `:vX.Y.Z` и выкладывает сборку фронтенда. Уведомление о результате приходит в Telegram.
4. Зафиксируй версию в соответствующем ADR и [backlog](docs/backlog.md), если релиз закрывает зафиксированную там веху.

Для исправления уже опубликованного релиза выпусти следующую версию и сохрани опубликованный тег в истории. Подробнее о деплое по тегам — в [ADR-021](docs/adr/021-independent-deployment.md).

## Мониторинг и логирование

В проекте настроен полный стек для мониторинга и логирования:

- **Prometheus** — сбор метрик
- **Alertmanager** — маршрутизация алертов в Telegram
- **node-exporter** — метрики хоста (CPU, RAM, диск)
- **Loki** — агрегация логов
- **Grafana** — визуализация

### Метрики (Prometheus)

Все семь работающих сервисов отдают метрики в формате Prometheus.

**Auth-сервис:**

- **Порт:** `8080` (Docker) / `8090` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `grpc_requests_total` — количество gRPC-запросов (method, status)
- `grpc_request_duration_ms` — длительность gRPC-запросов в мс
- `grpc_requests_in_flight` — gRPC-запросы в обработке

**Gateway:**

- **Порт:** `8081` (Docker) / `8091` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `http_requests_total` — количество HTTP-запросов (method, path, status)
- `http_request_duration_seconds` — длительность HTTP-запросов в секундах
- `http_requests_in_flight` — HTTP-запросы в обработке

Плюс **client-side gRPC-метрики исходящих вызовов** (см. [ADR-020](docs/adr/020-circuit-breaker-and-retry.md)):

- `grpc_client_requests_total{target, method, status}` — сколько Gateway вызывает downstream и с каким кодом.
- `grpc_client_request_duration_ms{target, method}` — сколько Gateway ждёт ответа.
- `grpc_client_requests_in_flight{target}` — сколько вызовов висит сейчас.
- `grpc_client_circuit_breaker_state{target}` — `0=closed`, `1=half-open`, `2=open`.
- `grpc_client_circuit_breaker_transitions_total{target, from, to}` — переходы состояний CB.
- `grpc_client_retry_attempts_total{target, method, result}` — retry-попытки (`result: success|failure`).

**Profiles:**

- **Порт:** `8080` (Docker) / `8092` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `grpc_requests_total` — количество gRPC-запросов (method, status)
- `grpc_request_duration_ms` — длительность gRPC-запросов в мс
- `grpc_requests_in_flight` — gRPC-запросы в обработке

**Exercises:**

- **Порт:** `8080` (Docker) / `8093` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `grpc_requests_total` — количество gRPC-запросов (method, status)
- `grpc_request_duration_ms` — длительность gRPC-запросов в мс
- `grpc_requests_in_flight` — gRPC-запросы в обработке

**Habits:**

- **Порт:** `8080` (Docker) / `8094` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `grpc_requests_total` — количество gRPC-запросов (method, status)
- `grpc_request_duration_ms` — длительность gRPC-запросов в мс
- `grpc_requests_in_flight` — gRPC-запросы в обработке

**Workouts:**

- **Порт:** `8080` (в контейнере) / `8085` (на хосте в Docker) / `8095` (локально)
- **Эндпоинт:** `/metrics`

Метрики:
- `grpc_requests_total` — количество gRPC-запросов (method, status)
- `grpc_request_duration_ms` — длительность gRPC-запросов в мс
- `grpc_requests_in_flight` — gRPC-запросы в обработке

**Leaderboard:**

- **Порт:** `8080` (в контейнере) / `8086` (на хосте в Docker) / `8096` (локально)
- **Эндпоинт:** `/metrics`
- **Метрики gRPC:** `grpc_requests_total`, `grpc_request_duration_ms`, `grpc_requests_in_flight`.

**Путь нормализуется** через chi RoutePattern, чтобы `/workouts/123` и `/workouts/456` не создавали отдельные серии (защита от взрыва кардинальности).

**Проверка:**

```bash
curl http://localhost:8080/metrics   # Auth
curl http://localhost:8081/metrics   # Gateway
curl http://localhost:8082/metrics   # Profiles
curl http://localhost:8083/metrics   # Exercises
curl http://localhost:8084/metrics   # Habits
curl http://localhost:8085/metrics   # Workouts
curl http://localhost:8086/metrics   # Leaderboard
```

### Логи (Loki + Promtail)

Логи собираются и хранятся в Loki, доставляются через Promtail.

Просмотр логов в Grafana:

1. Открой `http://localhost:3000`
2. Перейди в **Explore** → выбери **Loki**
3. Введи запрос: `{service="auth"}`

Доступные лейблы для фильтрации:

- `service` — имя сервиса (`auth`)
- `container` — имя контейнера (`auth-service`)
- `level` — уровень логирования (`INFO`, `WARN`, `ERROR`)

### Grafana

Grafana доступна по адресу: `http://localhost:3000`

- Логин: `admin`
- Пароль: `admin` (измените при первом входе)

Источники данных (Prometheus и Loki) подключаются автоматически через provisioning — конфиг в `infra/grafana/provisioning/datasources/datasources.yml`, монтируется в контейнер через `infra/compose.infra.yml`.

Дашборд нужно создать вручную: **+ → Create dashboard** → добавить панели с запросами к Prometheus (метрики) и Loki (логи). Пример запросов:

- `grpc_requests_total` — общее количество gRPC-запросов
- `grpc_request_duration_ms_bucket` — длительность gRPC-запросов
- `http_requests_total` — общее количество HTTP-запросов Gateway
- `http_request_duration_seconds_bucket` — длительность HTTP-запросов
- `rate(http_requests_total[1m])` — RPS по эндпоинтам
- `{service="auth"}` — логи Auth в Loki
- `{service="gateway"}` — логи Gateway в Loki
- `{service="profiles"}` — логи Profiles в Loki
- `{service="exercises"}` — логи Exercises в Loki
- `{service="habits"}` — логи Habits в Loki

> ⚠️ Дашборды Grafana не сохраняются при `task docker-down-v` (удаление volume `grafana-storage`). Для постоянного хранения настрой **provisioning** (папка `grafana/provisioning/`) или экспортируй дашборд в JSON и положи его в репозиторий.

### Retention

Данные мониторинга хранятся ограниченное время, чтобы не забивать диск:

- **Prometheus** — 15 дней (`--storage.tsdb.retention.time=15d`).
- **Loki** — 30 дней (`limits_config.retention_period: 720h`).

Оба хранят данные в volume (`prometheus_data`, `loki_data`), которые переживают `docker compose down` и `--force-recreate`. См. [ADR-018](docs/adr/018-storage-retention.md).

### Запуск мониторинга

```bash
task docker-up    # всё (приложение + инфраструктура)
task infra-up     # только инфраструктура (Caddy, Prometheus, Grafana, Loki, Promtail, Alertmanager, WARP, node-exporter)
task app-up       # только приложение (сервисы + БД + Redis)
```

### Управление Alertmanager

В заголовке алерта Telegram указано окружение. `[LOCAL]` — локальный мониторинг, `[PROD]` — серверный, `[UNKNOWN]` — метка окружения отсутствует. Например, `[PROD] [FIRING] ServiceDown`. См. [ADR-017](docs/adr/017-alerting.md#окружение-в-уведомлениях).

```bash
task secrets:generate                  # создать secrets/* из локального .env (автоматически в docker-up)
docker compose up -d alertmanager      # запустить
docker compose logs -f alertmanager    # логи
docker compose up -d --force-recreate alertmanager   # пересоздать для применения infra/alertmanager.yml
```

При деплое CI/CD передаёт серверному Prometheus значение `PROMETHEUS_ENVIRONMENT=prod`. При ручном пересоздании на сервере передайте его явно из корня проекта.

```bash
PROMETHEUS_ENVIRONMENT=prod docker compose --env-file .env \
  -f infra/compose.app.yml -f infra/compose.infra.yml \
  up -d --no-deps --force-recreate prometheus
```

### Проверка работы

**Метрики (Docker):**
```bash
curl http://localhost:8080/metrics
```

**Метрики (локально после `task auth:run`):**
```bash
curl http://localhost:8090/metrics
```

**Loki готов:**
```bash
curl http://localhost:3100/ready
```

## Бэкапы

PostgreSQL-базы (`auth_db`, `profiles_db`, `exercises_db`, `habits_db`, `workouts_db`) бэкапятся скриптом
[`scripts/backup-db.sh`](scripts/backup-db.sh).

Redis **не бэкапится** — там только refresh-токены (TTL 30 дней) и rate-limit-вёдра
(TTL секунды-минуты). При потере Redis пользователи просто перелогинятся.

### Что делает скрипт

- Дампит пять баз через `pg_dump` (контейнеры `auth-postgres`, `profiles-postgres`, `exercises-postgres`, `habits-postgres`, `workouts-postgres`).
- Сжимает каждый дамп через `gzip`.
- Кладёт в `/root/backups/YYYY-MM-DD_HH-MM-SS/` (папка на каждую дату).
- Удаляет папки старше `RETENTION_DAYS` (по умолчанию 7 дней).
- Падает с явной ошибкой при `pg_dump` failure или подозрительно маленьком дампе (< 100 байт).

### Как запускается

Через cron на продакшн-сервере:

```
0 3 * * * /root/projects/orange-team-microservices/scripts/backup-db.sh >> /var/log/backup.log 2>&1
```

Раз в сутки в 03:00 по часовому поясу cron на сервере. Логи — в `/var/log/backup.log`.

**Где лежат бэкапы**

**Локально на сервере:** `/root/backups/YYYY-MM-DD_HH-MM-SS/`. Ротация — 7 дней.

**Off-site (S3):** `s3://orange-team-backups/` в Selectel Object Storage (см. [ADR-014](docs/adr/014-backups-and-dr.md)). Структура:

```
s3://orange-team-backups/
├── auth/2026-10-07_03-48-09/auth_db.sql.gz
├── profiles/2026-10-07_03-48-09/profiles_db.sql.gz
├── exercises/2026-10-07_03-48-09/exercises_db.sql.gz
├── habits/2026-10-07_03-48-09/habits_db.sql.gz
└── workouts/2026-10-07_03-48-09/workouts_db.sql.gz
```

Ротация — 30 дней. Трафик между VDS и S3 внутри Selectel не тарифицируется.

**Как посмотреть, что в S3:**

```bash
rclone lsf -R selectel:orange-team-backups
```

**Переменные (в `scripts/backup-db.sh`):**

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `RCLONE_REMOTE` | `selectel` | Имя remote в `~/.config/rclone/rclone.conf`. Пустое — off-site отключается. |
| `S3_BUCKET` | `orange-team-backups` | Имя бакета. |
| `S3_RETENTION_DAYS` | `30` | Срок хранения в S3. |

**Конфиг rclone:** `~/.config/rclone/rclone.conf` на сервере. Расшифровывается из `scripts/rclone.conf.enc` (SOPS + age) при деплое через CD. См. [ADR-006](docs/adr/006-secrets-management.md).

> ⚠️ **Локальные бэкапы не защищают от смерти диска или удаления сервера.** Off-site — обязательное дополнение, реализовано в [ADR-014](docs/adr/014-backups-and-dr.md).

### Метрика бэкапа

После успешного бэкапа скрипт пишет в `backup-metrics/backup.prom` Unix-timestamp последнего успешного запуска. Директория монтируется в node-exporter через `--collector.textfile.directory`, метрика `backup_last_success_timestamp` доступна Prometheus.

Алерт `BackupTooOld` сработает, если бэкап старше 36 часов. Алерт `BackupMetricMissing` — если метрика пропала совсем. См. [ADR-017](docs/adr/017-alerting.md).

Проверить метрику:
```bash
curl -s http://localhost:9100/metrics | grep backup_last_success_timestamp
```
(порт 9100 — node-exporter; снаружи закрыт, доступен через SSH-туннель или с самого сервера)


### Восстановление из локального бэкапа

**1. Распаковать дамп:**

```bash
gunzip -c /root/backups/YYYY-MM-DD_HH-MM-SS/auth_db.sql.gz > /tmp/auth_db.sql
```

**2. Создать временную базу:**

```bash
docker exec -it auth-postgres psql -U test -d postgres -c "CREATE DATABASE auth_restore;"
```

**3. Залить дамп:**

```bash
docker exec -i auth-postgres psql -U test -d auth_restore < /tmp/auth_db.sql
```

**4. Проверить, что данные на месте:**

```bash
docker exec -it auth-postgres psql -U test -d auth_restore -c "SELECT COUNT(*) FROM auth.users;"
```

### Проверка восстановления

**Раз в месяц** — прогонять восстановление последнего дампа в тестовую базу
(`auth_restore`), убеждаться, что таблицы и данные на месте, удалять тестовую БД.

Бэкап без проверки восстановления — **не бэкап**. Классическая ошибка: cron годами
пишет дампы, при первом инциденте выясняется, что они побитые.

### Восстановление из S3 (off-site)

Если сервер потерян полностью — сначала восстановить проект на новом сервере (клонировать репо, развернуть через CD, чтобы `.env` и `rclone.conf` расшифровались), потом:

```bash
# 1. Список доступных дампов
rclone lsf selectel:orange-team-backups/auth/

# 2. Скачать нужный дамп
rclone copy selectel:orange-team-backups/auth/2026-10-07_03-48-09/auth_db.sql.gz /tmp/restore/

# 3. Распаковать
gunzip -c /tmp/restore/auth_db.sql.gz > /tmp/restore/auth_db.sql

# 4. Восстановить в чистую БД
docker exec -it auth-postgres psql -U test -d postgres -c "CREATE DATABASE auth_restore;"
docker exec -i auth-postgres psql -U test -d auth_restore < /tmp/restore/auth_db.sql

# 5. Проверить, что данные на месте
docker exec -it auth-postgres psql -U test -d auth_restore -c "SELECT COUNT(*) FROM auth.users;"
```

Полная процедура и цели RPO/RTO — в [ADR-014](docs/adr/014-backups-and-dr.md).

### Настройка cron (одноразово, при первом деплое)

```bash
ssh root@<SERVER_HOST>
crontab -e
# Добавить строку:
# 0 3 * * * /root/projects/orange-team-microservices/scripts/backup-db.sh >> /var/log/backup.log 2>&1
```

Проверка:

```bash
crontab -l              # должна быть строка
cat /var/log/backup.log # утром следующего дня
```

### Отключение бэкапов

Удалить строку из `crontab -e`. Скрипт останется в репозитории, но запускаться не будет.

## Тестирование

Юнит-тесты и интеграционные — раздельные. Каждый показывает покрытие только по своим пакетам.

### Юнит-тесты
```bash
task test
```

Одна строка на пакет с процентом покрытия. Без обвязки (`cmd`, `config`, `bootstrap`, `internal/gen`) и пакетов с только integration-тестами.

### Интеграционные тесты (Testcontainers)
```bash
task test-integration
```

Считает покрытие только по integration-пакетам: `pkg/postgres`, `pkg/ratelimit`, все `infrastructure/*_repo`.

### HTML-отчёт покрытия (по юнит-тестам)
```bash
task test-cover
```

Отчёт — в `coverage/coverage.html`. Построчная подсветка: что покрыто, что нет.

### Что не покрывается

Пакеты обвязки (точки входа, конфиги, DI-сборка, сгенерированный код) и тонкие обёртки — unit-тестами не покрываются. Полный список — в `COVERAGE_EXCLUDE` в `Taskfile.yml` и в [ADR-022](docs/adr/022-testing-strategy.md).

### Postman-коллекции

Postman-тесты разбиты по сервисам. `Setup` регистрирует пользователя и сохраняет данные для следующих коллекций. Переменные передаются через один активный **environment** (`pm.environment.get` / `pm.environment.set`). Коллекция Rate Limit может запускаться отдельно.

**Файлы** (`api/postman/`):

| Файл | Назначение | Порядок прогона |
|---|---|---|
| `env.example.json` | Шаблон environment: `base_url=http://localhost:8081` (Docker), токены, id. При первом запуске `run.sh` копирует его в `env.json`. | — (используется через `env.json`) |
| `run.sh` | Скрипт для автоматического прогона всех коллекций по порядку через Newman (`npx newman`). | — |
| `setup_collection.json` | Регистрация юзера, логин юзера, логин админа. Пишет `accessToken`, `adminToken`, `userId` в environment. | 1 |
| `auth_collection.json` | Вход, ротация refresh cookie, имя текущего аккаунта, выход и негативные сценарии. | 2 |
| `profiles_collection.json` | `/users/me`: lazy-create, patch, null-сброс, delete. | 3 |
| `exercises_collection.json` | Exercises: CRUD + RBAC. | 4 |
| `habits_collection.json` | Habits: CRUD + отметки + стрики. | 5 |
| `workouts_collection.json` | Workouts: тренировки, упражнения и балл в `GET /users/me`. | 6 |
| `leaderboard_collection.json` | Leaderboard: дневной, недельный и месячный рейтинги, границы UTC и порядок участников. | 7 |
| `rate_limit_collection.json` | Rate limiting. Самодостаточен, порядок не важен (в `run.sh` идёт последним). | — |

**Автоматический прогон (Newman + Docker):**

Запустить всё одной командой (поднимет Docker-стек, прогонит тесты, погасит стек):
```bash
task postman
```

При выборочном прогоне перечисли нужные коллекции в порядке запуска. Для свежего пользователя и токенов укажи `setup` явно:
```bash
task postman -- setup habits
task postman -- setup workouts
task postman -- setup leaderboard
task postman -- setup auth profiles
task postman -- setup auth rate_limit
```

Перед коллекцией Leaderboard скрипт проверяет `/ready` внутри контейнера, чтобы дождаться готовых топов.

Скрипт `api/postman/run.sh` запускает те же коллекции на уже поднятом стеке:
```bash
./api/postman/run.sh
```

При первом запуске скрипт создаёт `env.json` из `env.example.json`. Переменные (access-токены, id) сохраняются между коллекциями через `--export-environment`. Файл `env.json` добавлен в `.gitignore`, так как содержит реальные токены.

`Auth` входит заново и выполняет обновление и выход в одном прогоне. Cookie jar принимает `Set-Cookie` и передаёт refresh cookie между запросами. Для HTTP-прогона установите `GATEWAY_AUTH_COOKIE_SECURE=false` в локальном `services/gateway/.env`.

**Что покрыто:**

- **Setup** — регистрация, вход юзера и админа, проверка выдачи refresh cookie при входе юзера.
- **Auth** — вход, ротация refresh cookie и её удаление при выходе. С access-токеном из `/refresh` маршрут `GET /account/me` возвращает имя, указанное при регистрации. Коллекция проверяет ответы `401` при обновлении после выхода или с недействительным refresh-токеном, запросе к `/account/me` без токена и запросе к `/users/me` без токена или с недействительным access-токеном.
- **Profiles** — GET (lazy-create, `profile_completed=false`), PATCH (все 4 поля, частичный патч, null-сброс, невалидный weight → 400), DELETE → 204, повторный GET после DELETE (снова пустой).
- **Exercises** — RBAC (`POST` от user → 403), POST (admin, success + duplicate → 409 + validation → 400), GET (список, по id, not found → 404), PATCH (admin: difficulty, name), DELETE (admin: 204, повторный → 204, soft delete через `is_deleted=true`).
- **Habits** — GET (пустой список), POST (success + validation → 400 + duplicate → 409), GET (список, по id, not found → 404), PATCH (name), POST `/complete` (сегодня → 204, повторно → идемпотентно, будущее → 400), GET `/completions` (история + invalid period → 400), DELETE `/complete` → `completed_today=false`, DELETE (204 + идемпотентный повтор + deleted not in list).
- **Workouts** — создание, чтение, изменение и удаление тренировок, установка и сброс интенсивности, отклонение недопустимого перехода статуса. Добавление, изменение и удаление упражнений с проверкой списка. Завершение тренировки и проверка прироста балла в `GET /users/me`.
- **Leaderboard** — HTTP 200 для трёх периодов, календарные границы UTC, последовательные места и сортировка по убыванию очков.

**Как использовать (ручной прогон в Postman):**

1. Открой Postman → **Environments** → **Import** → выбери `env.json` (если его нет, скопируй `env.example.json` в `env.json`). Активируй его.
2. Импортируй коллекции `setup_collection.json`, `auth_collection.json`, `profiles_collection.json`, `exercises_collection.json`, `habits_collection.json`, `workouts_collection.json`, `leaderboard_collection.json`.
3. Прогоняй коллекции **по порядку** через **Run collection**:
   - Setup (генерирует email, регистрирует юзера, получает токены).
   - Auth.
   - Profiles.
   - Exercises.
   - Habits.
   - Workouts.
   - Leaderboard.

> 💡 `base_url` в `env.example.json` — `http://localhost:8081` для Gateway в Docker. Для `task gateway:run` используй `http://localhost:8091`. При ручных запросах через Caddy используй `http://localhost` локально или `https://sololevelingms.duckdns.org` на сервере. Пути коллекций, включая `/login` и `/refresh`, остаются прежними.

> Прогоняй Setup перед Auth и коллекциями защищённых маршрутов. При каждом прогоне Setup сам генерирует новый `email`.

**Переменные environment:**

| Переменная | Кто пишет | Назначение |
|------------|-----------|------------|
| `base_url` | — (руками / env-файл) | Адрес Gateway |
| `email` | Setup (pre-request) | Уникальный email, генерируется автоматически |
| `password` | — | Пароль юзера по умолчанию |
| `fullName` | — | Полное имя юзера |
| `adminEmail` / `adminPassword` | — | Учётка админа (должна быть в БД) |
| `accessToken` | Setup, Auth (вход и обновление) | JWT access-токен |
| `adminToken` | Setup | JWT admin-токен (для RBAC-мутаций) |
| `userId` | Setup | ID юзера (после register) |
| `exerciseId` | Exercises (POST) | ID созданного упражнения |
| `habitId` | Habits (POST) | ID созданной привычки |

> ⚠️ `adminEmail` / `adminPassword` в environment — это учётка, которая должна существовать в `auth_db` с ролью `admin`. Создать вручную:
> ```bash
> docker exec -it auth-postgres psql -U test -d auth_db \
>   -c "INSERT INTO auth.users (id, email, password_hash, full_name, role) VALUES (gen_random_uuid(), 'admin@example.com', '<bcrypt-хэш>', 'Admin', 'admin');"
> ```
> Проще: сначала зарегистрировать через `POST /register`, потом вручную поменять `role='admin'` в БД и перелогиниться.

#### Rate Limiting коллекция

Отдельная коллекция для проверки rate limiting:

- **Расположение:** `api/postman/rate_limit_collection.json`
- **Покрытие:** 9 проверок (5 успешных попыток, 6-я → 429, Retry-After, 7-я → 429)
- **Автоматизация:** pre-request скрипт генерирует уникальный email, чтобы каждый запуск имел своё ведро. Запускается автоматически в `task postman` (в самом конце).

**Что покрыто:**

- 5 попыток `/login` — все `401` (пароль неверный, но запрос проходит)
- 6-я попытка — `429 Too Many Requests` с заголовком `Retry-After`
- 7-я попытка сразу — снова `429` (ведро пустое)

**Как использовать:**

1. Импортируй файл `api/postman/rate_limit_collection.json` в Postman.
2. Убедись, что переменная `base_url` = `http://localhost:8081` (Docker) или `http://localhost:8091` (локально).
3. Запусти коллекцию через **Run collection** с **Delay = 0 ms** — важно, чтобы запросы шли подряд без задержек.
4. Должно быть `totalPass: 9`, `totalFail: 0`.

> ⚠️ Коллекция рассчитана на пустое ведро. Если запустить её дважды подряд — второй раз начнётся с уже исчерпанного ведра. Pre-request генерирует уникальный email, поэтому повторный запуск сработает корректно.

### Браузерные тесты фронтенда

Playwright запускает Vite на `127.0.0.1:5174` и подменяет ответы Gateway. Браузерные тесты можно запускать без Docker и PostgreSQL. Они покрывают сессию, рейтинг, профиль, каталог упражнений, привычки и тренировки. Раздачу готовых файлов и проксирование к реальному Gateway проверяйте [через Caddy](#локальная-проверка-через-caddy).

Для запуска из корня проекта установите зависимости и Chromium.

```bash
npm --prefix frontend ci
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:browser
```

Если Google Chrome уже установлен, после `npm --prefix frontend ci` можно запустить тесты в нём:

```bash
PLAYWRIGHT_CHANNEL=chrome npm --prefix frontend run test:browser
```

Чтобы посмотреть шаги тестов рейтинга в интерфейсе Playwright, запустите его в режиме UI.

```bash
npm --prefix frontend run test:browser -- leaderboard.spec.ts --ui
```

## Управление миграциями

Миграции применяются **автоматически** при:

- локальном запуске сервиса с PostgreSQL — `task <svc>:run` поднимает БД и прогоняет `migrate up`;
- запуске в Docker — `task docker-up` (сервисы `migrate-*` в `infra/compose.app.yml`).

> ⚠️ Миграции **не создают базу данных** — они только создают таблицы и схему внутри существующей БД. Если база `auth_db` (или `profiles_db`) отсутствует, миграция упадёт с ошибкой `database "..." does not exist`.

Для создания БД вручную:
```bash
docker exec -it auth-postgres psql -U test -c "CREATE DATABASE auth_db;"
docker exec -it profiles-postgres psql -U test -c "CREATE DATABASE profiles_db;"
docker exec -it exercises-postgres psql -U test -c "CREATE DATABASE exercises_db;"
docker exec -it habits-postgres psql -U test -c "CREATE DATABASE habits_db;"
docker exec -it workouts-postgres psql -U test -c "CREATE DATABASE workouts_db;"
```

Или просто удали volumes и подними заново — `task docker-up` создаст БД автоматически из переменной `POSTGRES_DB` в `.env`:
```bash
task docker-down-v
task docker-up
```

### Создать новую миграцию
```bash
task <service-name>:migrate-create -- create_users_table
```

## Переменные окружения

В проекте **восемь файлов `.env`** — по одному на каждый контекст:

- **Корневой `.env`** — порты для `docker-compose` и Grafana.
- **`services/auth/.env`** — переменные Auth Service.
- **`services/gateway/.env`** — переменные Gateway Service.
- **`services/profiles/.env`** — переменные Profiles Service.
- **`services/exercises/.env`** — переменные Exercises Service.
- **`services/habits/.env`** — переменные Habits Service.
- **`services/workouts/.env`** — переменные Workouts Service.
- **`services/leaderboard/.env`** — переменные Leaderboard Service.

У каждого есть шаблон `.env.example` (в той же папке). Реальные `.env` в `.gitignore` и **не коммитятся**.

### Корневой `.env`

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `POSTGRES_PORT` | `5432` | Порт PostgreSQL на хосте |
| `AUTH_REDIS_PORT` | `6379` | Порт Redis (Auth) на хосте |
| `GATEWAY_REDIS_PORT` | `6380` | Порт Redis (Gateway) на хосте |
| `AUTH_GRPC_PORT` | `50051` | Порт gRPC Auth на хосте |
| `AUTH_HTTP_PORT` | `8080` | Порт HTTP Auth (health/metrics) на хосте |
| `GATEWAY_HTTP_PORT` | `8081` | Порт HTTP Gateway на хосте |
| `PROFILES_POSTGRES_PORT` | `5433` | Порт PostgreSQL (Profiles) на хосте |
| `PROFILES_GRPC_PORT` | `50052` | Порт gRPC Profiles на хосте |
| `PROFILES_HTTP_PORT` | `8082` | Порт HTTP Profiles (health/metrics/ready) на хосте |
| `EXERCISES_POSTGRES_PORT` | `5434` | Порт PostgreSQL (Exercises) на хосте |
| `EXERCISES_GRPC_PORT` | `50053` | Порт gRPC Exercises на хосте |
| `EXERCISES_HTTP_PORT` | `8083` | Порт HTTP Exercises (health/metrics/ready) на хосте |
| `HABITS_POSTGRES_PORT` | `5435` | Порт PostgreSQL (Habits) на хосте |
| `HABITS_GRPC_PORT` | `50054` | Порт gRPC Habits на хосте |
| `HABITS_HTTP_PORT` | `8084` | Порт HTTP Habits (health/metrics/ready) на хосте |
| `WORKOUTS_POSTGRES_PORT` | `5436` | Порт PostgreSQL (Workouts) на хосте |
| `WORKOUTS_GRPC_PORT` | `50055` | Порт gRPC Workouts на хосте |
| `WORKOUTS_HTTP_PORT` | `8085` | Порт HTTP Workouts (health/metrics/ready) на хосте |
| `LEADERBOARD_GRPC_PORT` | `50056` | Порт gRPC Leaderboard на хосте |
| `LEADERBOARD_HTTP_PORT` | `8086` | Порт HTTP Leaderboard (health/metrics/ready) на хосте |
| `PROMETHEUS_PORT` | `9090` | Порт Prometheus на хосте |
| `PROMETHEUS_ENVIRONMENT` | `local` | Метка окружения для алертов Prometheus. Деплой задаёт `prod` на сервере |
| `GRAFANA_PORT` | `3000` | Порт Grafana на хосте |
| `GRAFANA_PASSWORD` | `admin` | Пароль администратора Grafana |
| `LOKI_PORT` | `3100` | Порт Loki на хосте |
| `NODE_EXPORTER_PORT` | `9100` | Порт node-exporter на хосте (только локально) |
| `ALERTMANAGER_PORT` | `9093` | Порт Alertmanager на хосте |
| `TELEGRAM_BOT_TOKEN` | — | Токен Telegram-бота (от `@BotFather`). Секрет, в `.env.enc` |
| `TELEGRAM_CHAT_ID` | — | chat_id получателя уведомлений. Узнать: `https://api.telegram.org/bot<TOKEN>/getUpdates` |
| `DOMAIN` | `sololevelingms.duckdns.org` | Публичный домен для Caddy (см. [ADR-015](docs/adr/015-https-caddy.md)) |

### `services/auth/.env`

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `GRPC_PORT` | `:50051` | Порт gRPC-сервера (внутри контейнера) |
| `HTTP_PORT` | `:8080` | Порт HTTP-сервера для /health и /metrics (внутри контейнера) |
| `JWT_SECRET` | — | Секрет для подписи JWT (минимум 32 байта) |
| `JWT_ISSUER` | `auth-service` | Издатель токена |
| `JWT_AUDIENCE` | `orange-team` | Аудитория токена |
| `ACCESS_TOKEN_TTL` | `15m` | Время жизни access-токена |
| `REFRESH_TOKEN_TTL` | `720h` | Время жизни refresh-токена (30 дней) |
| `ENABLE_REFLECTION` | `true` | gRPC reflection (для grpcurl). В проде — `false` |
| `POSTGRES_HOST` | `postgres-auth` | Хост PostgreSQL внутри Docker-сети |
| `POSTGRES_PORT` | `5432` | Порт PostgreSQL |
| `POSTGRES_USER` | `test` | Пользователь БД |
| `POSTGRES_PASSWORD` | — | Пароль БД |
| `POSTGRES_DB` | `auth_db` | Имя базы данных |
| `POSTGRES_TIMEOUT` | `30s` | Таймаут операций с БД |
| `REDIS_ADDR` | `redis-auth:6379` | Адрес Redis внутри Docker-сети |
| `REDIS_PASSWORD` | — | Пароль Redis (для локали можно простой, для прода — `openssl rand -hex 32`) |
| `REDIS_DB` | `0` | Номер логической БД Redis |
| `ENABLE_TLS` | `true` | Использовать TLS для gRPC |
| `TLS_CERT_FILE` | `/app/certs/server.crt` | Путь к сертификату (внутри контейнера) |
| `TLS_KEY_FILE` | `/app/certs/server.key` | Путь к приватному ключу |

### `services/gateway/.env`

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `GATEWAY_HTTP_PORT` | `:8081` | HTTP-порт Gateway (внутри контейнера) |
| `AUTH_GRPC_ADDR` | `auth-service:50051` | Адрес Auth Service для gRPC-вызовов |
| `PROFILES_GRPC_ADDR` | `profiles-service:50052` | Адрес Profiles Service для gRPC-вызовов |
| `EXERCISES_GRPC_ADDR` | `exercises-service:50053` | Адрес Exercises Service для gRPC-вызовов |
| `HABITS_GRPC_ADDR` | `habits-service:50054` | Адрес Habits Service для gRPC-вызовов |
| `WORKOUTS_GRPC_ADDR` | `workouts-service:50055` | Адрес Workouts Service для gRPC-вызовов |
| `LEADERBOARD_GRPC_ADDR` | `leaderboard-service:50056` | Адрес Leaderboard Service для gRPC-вызовов |
| `GATEWAY_TIMEOUT` | `10s` | Таймаут исходящих gRPC-запросов Gateway |
| `GATEWAY_LEADERBOARD_NAMES_TIMEOUT` | `500ms` | Таймаут запроса имён участников рейтинга через `Auth.GetAccountNames`. Значение должно быть положительным |
| `REFRESH_TOKEN_TTL` | `720h` | Срок жизни refresh cookie, не менее секунды. Используйте тот же срок, что в `services/auth/.env` |
| `GATEWAY_AUTH_COOKIE_SECURE` | `true` | Атрибут `Secure` для refresh cookie. `false` используется для локального HTTP |
| `GATEWAY_AUTH_TRUSTED_ORIGINS` | Пустой список | Доверенные origin через запятую, со схемой и портом при необходимости, без пути и завершающего слеша |
| `TRUSTED_PROXIES` | — | CIDR-список доверенных прокси через запятую. Пусто — X-Forwarded-For игнорируется |
| `REDIS_ADDR` | `redis-gateway:6379` | Адрес Redis (свой инстанс) внутри Docker-сети |
| `REDIS_PASSWORD` | — | Пароль Redis (для локали можно простой, для прода — `openssl rand -hex 32`) |
| `REDIS_DB` | `0` | Номер логической БД Redis |
| `RATE_LIMIT_ENABLED` | `true` | Включить rate limiting |
| `RATE_LIMIT_LOGIN_RATE` | `5` | Токенов в минуту для `/login` |
| `RATE_LIMIT_LOGIN_BURST` | `5` | Вместимость ведра для `/login` |
| `RATE_LIMIT_LOGIN_INTERVAL` | `1m` | Период восстановления |
| `RATE_LIMIT_REGISTER_RATE` | `3` | Токенов в минуту для `/register` |
| `RATE_LIMIT_REGISTER_BURST` | `3` | Вместимость ведра |
| `RATE_LIMIT_REGISTER_INTERVAL` | `1m` | Период восстановления |
| `RATE_LIMIT_REFRESH_RATE` | `20` | Токенов в минуту для `/refresh` |
| `RATE_LIMIT_REFRESH_BURST` | `20` | Вместимость ведра |
| `RATE_LIMIT_REFRESH_INTERVAL` | `1m` | Период восстановления |
| `RATE_LIMIT_DEFAULT_RATE` | `60` | Токенов в минуту для защищённых |
| `RATE_LIMIT_DEFAULT_BURST` | `60` | Вместимость ведра |
| `RATE_LIMIT_DEFAULT_INTERVAL` | `1m` | Период восстановления |
| `GRPC_CLIENT_TLS_MODE` | `insecure` | Режим TLS для исходящих gRPC-соединений (`disabled` / `insecure` / `verify`) |

### `services/exercises/.env`

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `GRPC_PORT` | `:50053` | Порт gRPC-сервера (внутри контейнера) |
| `HTTP_PORT` | `:8080` | Порт HTTP-сервера для /health, /ready и /metrics (внутри контейнера) |
| `ENABLE_REFLECTION` | `true` | gRPC reflection (для grpcurl). В проде — `false` |
| `POSTGRES_HOST` | `postgres-exercises` | Хост PostgreSQL внутри Docker-сети |
| `POSTGRES_PORT` | `5432` | Порт PostgreSQL |
| `POSTGRES_USER` | `test` | Пользователь БД |
| `POSTGRES_PASSWORD` | — | Пароль БД |
| `POSTGRES_DB` | `exercises_db` | Имя базы данных |
| `POSTGRES_TIMEOUT` | `30s` | Таймаут операций с БД |
| `ENABLE_TLS` | `true` | Использовать TLS для gRPC |
| `TLS_CERT_FILE` | `/app/certs/server.crt` | Путь к сертификату (внутри контейнера) |
| `TLS_KEY_FILE` | `/app/certs/server.key` | Путь к приватному ключу |

### `services/habits/.env`

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `GRPC_PORT` | `:50054` | Порт gRPC-сервера (внутри контейнера) |
| `HTTP_PORT` | `:8080` | Порт HTTP-сервера для /health, /ready и /metrics (внутри контейнера) |
| `ENABLE_REFLECTION` | `true` | gRPC reflection (для grpcurl). В проде — `false` |
| `POSTGRES_HOST` | `postgres-habits` | Хост PostgreSQL внутри Docker-сети |
| `POSTGRES_PORT` | `5432` | Порт PostgreSQL |
| `POSTGRES_USER` | `test` | Пользователь БД |
| `POSTGRES_PASSWORD` | — | Пароль БД |
| `POSTGRES_DB` | `habits_db` | Имя базы данных |
| `POSTGRES_TIMEOUT` | `30s` | Таймаут операций с БД |
| `ENABLE_TLS` | `true` | Использовать TLS для gRPC |
| `TLS_CERT_FILE` | `/app/certs/server.crt` | Путь к сертификату (внутри контейнера) |
| `TLS_KEY_FILE` | `/app/certs/server.key` | Путь к приватному ключу |

### `services/workouts/.env`

| Переменная | Значение в `.env.example` | Назначение |
|------------|----------------------|------------|
| `GRPC_PORT` | `:50055` | Порт gRPC-сервера (внутри контейнера) |
| `HTTP_PORT` | `:8080` | Порт HTTP-сервера для /health, /ready и /metrics (внутри контейнера) |
| `PROFILES_GRPC_ADDR` | `profiles-service:50052` | Адрес Profiles в Docker-сети (из шаблона) |
| `EXERCISES_GRPC_ADDR` | `exercises-service:50053` | Адрес Exercises в Docker-сети (из шаблона) |
| `GRPC_CLIENT_TLS_MODE` | `insecure` | Режим TLS для исходящих gRPC-соединений |
| `WORKOUTS_TIMEOUT` | `10s` | Таймаут исходящих gRPC-запросов |
| `ENABLE_REFLECTION` | `true` | gRPC reflection (для grpcurl) |
| `POSTGRES_HOST` | `postgres-workouts` | Хост PostgreSQL внутри Docker-сети |
| `POSTGRES_PORT` | `5432` | Порт PostgreSQL |
| `POSTGRES_USER` | `test` | Пользователь БД |
| `POSTGRES_PASSWORD` | — | Пароль БД |
| `POSTGRES_DB` | `workouts_db` | Имя базы данных |
| `POSTGRES_TIMEOUT` | `30s` | Таймаут операций с БД |
| `ENABLE_TLS` | `true` | Использовать TLS для gRPC |
| `TLS_CERT_FILE` | `/app/certs/server.crt` | Путь к сертификату (внутри контейнера) |
| `TLS_KEY_FILE` | `/app/certs/server.key` | Путь к приватному ключу |

Настройки Circuit Breaker и Retry (`WORKOUTS_CB_*`, `WORKOUTS_RETRY_*`) перечислены в [шаблоне окружения Workouts](services/workouts/.env.example).

### `services/leaderboard/.env`

| Переменная | Значение в шаблоне | Назначение |
|---|---|---|
| `GRPC_PORT` | `:50056` | Порт gRPC-сервера |
| `HTTP_PORT` | `:8080` | Порт проверок состояния и метрик |
| `WORKOUTS_GRPC_ADDR` | `workouts-service:50055` | Адрес Workouts для gRPC-вызовов |
| `GRPC_CLIENT_TLS_MODE` | `insecure` | TLS для соединения с Workouts |
| `LEADERBOARD_TIMEOUT` | `5s` | Таймаут одной попытки gRPC-вызова |
| `LEADERBOARD_TOP_LIMIT` | `100` | Максимальное число участников в одном топе |
| `LEADERBOARD_REFRESH_INTERVAL` | `1m` | Интервал обновления топов |
| `LEADERBOARD_REFRESH_TIMEOUT` | `10s` | Таймаут обновления одного топа с учётом повторных попыток |

Настройки серверного TLS, Circuit Breaker и Retry перечислены в [шаблоне окружения Leaderboard](services/leaderboard/.env.example).

### Общие настройки

Логгер применяется ко всем сервисам, но переменные задаются в каждом `.env` одинаково:

| Переменная | Значение по умолчанию | Назначение |
|------------|----------------------|------------|
| `LOGGER_LEVEL` | `DEBUG` | Уровень логирования (`DEBUG`, `INFO`, `WARN`, `ERROR`) |
| `LOGGER_FORMAT` | `json` | Формат логов (`text` или `json`) |
| `LOGGER_FOLDER` | `logs` | Папка для файлов логов |

> ⚠️ Реальные `.env` **не коммитятся** в репозиторий (добавлены в `.gitignore`). Для запуска скопируйте `.env.example` в `.env` в корне и в папках семи сервисов и заполните секреты.

## Architecture Decision Records

Ключевые архитектурные решения проекта зафиксированы в ADR — отдельные файлы в папке [`docs/adr/`](docs/adr/).

Список решений:

- [ADR-001: Профиль пользователя](docs/adr/001-profile.md) — lazy-create, nullable-поля, `profile_completed`
- [ADR-002: user_workout_score](docs/adr/002-user-workout-score.md) — почему не хранится в Profiles
- [ADR-003: Транзакции](docs/adr/003-transactions.md) — границы транзакций и sync-вызовы
- [ADR-004: Паттерны микросервисов](docs/adr/004-microservices-patterns.md) — что используем, что нет
- [ADR-005: Распределение портов](docs/adr/005-port-allocation.md) — диапазоны и смещение +10
- [ADR-006: Управление секретами](docs/adr/006-secrets-management.md) — SOPS + age
- [ADR-007: Известные проблемы и технический долг](docs/adr/007-known-issues.md) — что осталось до продакшена
- [ADR-008: Жизненный цикл упражнения](docs/adr/008-exercise-lifecycle.md) — immutable type, snapshot difficulty, soft delete
- [ADR-009: Карта зависимостей сервисов](docs/adr/009-service-dependencies.md) — кто кого зовёт, правила
- [ADR-010: Общие инфраструктурные пакеты](docs/adr/010-shared-infrastructure-packages.md) — что выносим в pkg, что оставляем локально
- [ADR-011: Naming conventions и Code style](docs/adr/011-naming-and-code-style.md) — соглашения по именованию и стилю
- [ADR-012: Оптимизация CI/CD](docs/adr/012-ci-cd-optimization.md) — matrix + docker cache
- [ADR-013: Требования к инфраструктуре](docs/adr/013-infrastructure-requirements.md) — сколько RAM/CPU/диска нужно на каждом этапе
- [ADR-014: Бэкапы и DR](docs/adr/014-backups-and-dr.md) — off-site бэкапы в Selectel S3
- [ADR-015: HTTPS через Caddy](docs/adr/015-https-caddy.md) — TLS-терминация, Let's Encrypt, DuckDNS
- [ADR-016: Сетевая безопасность](docs/adr/016-network-security.md) — bind на 127.0.0.1, ufw, fail2ban, insecure gRPC
- [ADR-017: Alerting](docs/adr/017-alerting.md) — Alertmanager + Telegram, правила алертов
- [ADR-018: Retention метрик и логов](docs/adr/018-storage-retention.md) — Prometheus 15 дней, Loki 30 дней
- [ADR-019: Эволюция в сторону микросервисов](docs/adr/019-microservices-evolution.md) — roadmap: независимый деплой, failure isolation, event bus, tracing
- [ADR-020: Circuit Breaker и Retry для gRPC-клиентов](docs/adr/020-circuit-breaker-and-retry.md) — fail-fast, retry read-методов, client-side метрики
- [ADR-021: Независимый деплой сервисов](docs/adr/021-independent-deployment.md) — разделение compose, semver, точечный деплой изменённых сервисов
- [ADR-022: Стратегия тестирования](docs/adr/022-testing-strategy.md) — unit, integration, e2e, что не покрываем
- [ADR-023: Сервис привычек (Habits)](docs/adr/023-habits.md) — трекер привычек, стрики, отметки выполнения
- [ADR-024: Kafka и сервис Notification](docs/adr/024-kafka-notification.md) — event bus, асинхронные уведомления
- [ADR-025: Сервис тренировок (Workouts)](docs/adr/025-workouts.md) — тренировки, score, optimistic locking, зависимости от Profiles и Exercises
- [ADR-026: Сервис рейтинга (Leaderboard)](docs/adr/026-leaderboard.md) — периоды UTC, снимки рейтинга и связь с Workouts
- [ADR-027: Веб-фронтенд](docs/adr/027-web-frontend.md) — маршруты приложения, браузерная сессия и раздача через Caddy

Подробнее — в [docs/adr/README.md](docs/adr/README.md).
