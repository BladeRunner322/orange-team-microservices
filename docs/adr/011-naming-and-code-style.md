# ADR-011: Naming conventions и Code style

## Контекст

Проект развивается: Auth, Gateway, Profiles, Exercises, в плане — Habits, Workouts, Leaderboard. При разработке каждого сервиса принимались локальные решения по именованию и стилю кода. Из-за отсутствия единых правил накопился разнобой:

- В Auth параметры usecase с суффиксом `Str` (`emailStr`), в Exercises — с `Raw` (`nameRaw`).
- Проверка ошибок в usecases — где-то плоский стиль (два `if`), где-то вложенный.
- Логирование VO — где-то `.String()` явно, где-то нет.
- Скан моделей из БД — в Profiles inline, в Exercises метод `Scan`.
- Порядок методов в `ports.Repository` — у каждого сервиса свой.
- Обёртка ошибок `ModelToDomain` — в Profiles без контекста, в Exercises с id.

Без явных правил каждый новый сервис будет плодить новые варианты. Это затрудняет чтение и поддержку.

Этот ADR фиксирует соглашения — **не архитектурные решения, а стиль**. Отвечает на вопросы «как называть» и «как писать».

## Решение

### Naming conventions

**N-1. Мапперы proto ↔ domain.**

Симметричный нейминг: **`<куда><что>From<откуда>`**. Направление и роль видны из имени.

- **Поле из proto → domain:** `domain<Field>FromProto`. Пример: `domainStatusFromProto`, `domainWeightFromProto`, `domainDifficultyFromProto`.
- **Объект domain ← proto:** `domain<Type>FromProto`. Пример: `domainWorkoutPatchFromProto`, `domainWorkoutExercisePatchFromProto`.
- **Объект proto ← domain:** `proto<Type>FromDomain`. Пример: `protoWorkoutFromDomain`, `protoWorkoutExerciseFromDomain`, `protoExerciseFromDomain`.
- **Универсальный парсер скаляра:** `domain<Type>From<SourceType>`. Пример: `domainUUIDFromString`.

**Почему так:**

1. **Симметрия.** `domainXFromProto` и `protoXFromDomain` — зеркальны. Оба направления используют один шаблон.
2. **Направление в имени.** `domainWeightFromProto` читается как «domain Weight from proto». Без `To`/`From`-смеси.
3. **Роль видна из сигнатуры.** `domainStatusFromProto(*string)` — поле (принимает скаляр). `domainWorkoutPatchFromProto(*PatchWorkoutRequest)` — объект (принимает целое сообщение). Разные роли — разный второй сегмент имени (`Field` vs `Type`).
4. **Явный источник.** В `protoExerciseFromDomain` суффикс `FromDomain` указывает, что функция принимает доменный объект.

**Поле vs объект — различие видно по префиксу:**

| Сигнатура | Имя | Что это |
|---|---|---|
| `domainStatusFromProto(*string)` | поле | одно скалярное поле из proto |
| `domainWorkoutPatchFromProto(*PatchWorkoutRequest)` | объект | целое proto-сообщение → domain-патч |
| `domainUUIDFromString(string)` | универсальный парсер | `string` → `uuid.UUID`, не привязан к полю |

**Универсальные парсеры скаляров.** Если функция принимает **само значение** (а не request целиком) и используется в нескольких request-типах — используем `domain<Type>From<SourceType>`.

Пример:
```go
func domainUUIDFromString(raw string) (uuid.UUID, error) {
    id, err := uuid.Parse(raw)
    if err != nil {
        return uuid.Nil, fmt.Errorf("parse id: %w", err)
    }
    return id, nil
}
```

Используется как `domainUUIDFromString(req.Id)` в `GetWorkout`, `PatchWorkout`, `DeleteWorkout`, `GetWorkoutExercises` и т.д. — в разных сообщениях, у разных полей.

**Стандарт — `raw`-значение, не request целиком.** Принимать `request` — не используем. Даже если request один. Причины: единый стиль, переиспользование, типобезопасность вызова.

**Применение к существующим сервисам.**

Workouts первым применил этот стандарт. Мапперы gRPC в Auth, Profiles, Exercises и Habits также приведены к нему.

Если результат преобразования — параметры сценария, имя описывает их, например `registerParamsFromProto`. Если protobuf-ответ собирается из токенов или структуры порта, указываем этот источник, например `protoLoginResponseFromTokens` и `protoValidateTokenResponseFromUserInfo`.

**N-2. Методы репозитория — CRUD-alphabetical.**

Порядок:
1. `Create`
2. `Get<Entity>` (одно)
3. `Get<Entities>` (список)
4. `Update`
5. `Delete` / `MarkDeleted` / `Remove`

**Почему так:** соответствует CRUD-модели (создать → прочитать → обновить → удалить), совпадает с алфавитным порядком имён файлов (если методы разбиты по файлам), сохраняется в godoc и IDE-автодополнении.

**N-3. Параметры usecase: суффикс `Raw`.**

Сырые значения, которые ещё не прошли валидацию в VO, получают суффикс `Raw`:

```go
func (uc *CreateExercise) Execute(
    ctx context.Context,
    nameRaw string,
    descriptionRaw string,
    difficultyRaw int,
    exerciseTypeRaw string,
) (domain.Exercise, error) {
    name, err := domain.NewName(nameRaw)
    // ...
}
```

**Почему `Raw`, а не `Str`:** `Str` не подходит для чисел (`difficultyRaw int`). `Raw` — универсален и семантичен: «сырое значение».

**N-4. Геттеры: имя метода = имя типа.**

```go
func (e Exercise) ExerciseType() ExerciseType { return e.exerciseType }
func (p Profile) Sex() *Sex { return p.sex }
func (u User) Email() Email { return u.email }
```

**Почему так:** единообразие. `GetX`-префикс не пишем — в Go это конвенция.

### Code style

**CS-1. Проверка ошибок — вложенный стиль.**

**Стандарт:**
```go
if err != nil {
    if errors.Is(err, domain.ErrX) {
        return ..., domain.ErrX
    }
    return ..., fmt.Errorf("operation: %w", err)
}
```

**Не используем:** плоский стиль (два отдельных `if`).

**Почему вложенный:** явный «ошибка → какая ошибка», классический Go-стиль, не даёт забыть про `err == nil`.

**CS-2. Логирование VO и `uuid.UUID` — без `.String()`.**

`slog` сам вызывает `String()` у типов, реализующих `fmt.Stringer`. Явное `.String()` избыточно.

**Правильно:**
```go
log.Info("exercise fetched", "exercise_id", id, "name", exercise.Name())
```

**Неправильно:**
```go
log.Info("exercise fetched", "exercise_id", id.String(), "name", exercise.Name().String())
```

**CS-3. Метод `Scan(row postgres.Row) error` на модели — стандарт.**

```go
func (m *ExerciseModel) Scan(row postgres.Row) error {
    return row.Scan(&m.ID, &m.Name, &m.Description, ...)
}
```

Применяем везде, где мест скана больше одного. Inline-скан в репозитории (как в Profiles) — устаревший вариант.

**Почему:** единый порядок полей, правка при добавлении нового поля — в одном месте.

**CS-4. Обёртка ошибок `ModelToDomain` с id записи.**

При маппинге модели в домен оборачивать ошибку с id:

```go
exercise, err := ModelToDomain(m)
if err != nil {
    return domain.Exercise{}, fmt.Errorf("exercise %s: %w", m.ID, err)
}
```

**Почему:** в списках (`GetExercises`) важно видеть, **какая** запись не разобралась — иначе непонятно, где в БД искать мусор.

**CS-5. `nil` slice при ошибке, `make([]T, 0)` при успехе.**

```go
func (r *Repository) GetExercises(ctx context.Context) ([]domain.Exercise, error) {
    // ...
    rows, err := r.pool.Query(ctx, query)
    if err != nil {
        return nil, fmt.Errorf("query exercises: %w", err)  // nil при ошибке
    }
    // ...
    exercises := make([]domain.Exercise, 0)  // make при успехе
    // ...
}
```

**Почему:** `nil` slice → JSON `null`, `make([]T, 0)` → JSON `[]`. Клиенты ждут массив, не `null`.

**CS-6. `RETURNING` + `QueryRow` при возврате сущности; `Exec` + `RowsAffected` без.**

| Операция | Возврат | Go |
|---|---|---|
| `Create` (INSERT) | сущность | `QueryRow` + `Scan` + `RETURNING` |
| `Update` (UPDATE) | сущность | `QueryRow` + `Scan` + `RETURNING` |
| `MarkDeleted` (UPDATE) | `error` | `Exec` + `RowsAffected` |
| `Delete` (DELETE) | `error` | `Exec` + `RowsAffected` |

**Почему:** `Exec` не читает `RETURNING`. Если метод возвращает сущность и SQL меняет данные — нужен `RETURNING` для получения актуального состояния из БД (`created_at`, `updated_at`).

**CS-7. `MarkDeleted` в репозитории — soft delete через `deleted_at`.**

```sql
UPDATE <table>
SET deleted_at = NOW(), updated_at = NOW()
WHERE id = $1 AND deleted_at IS NULL
```

**Почему:**
- `is_deleted BOOL` хранит только факт, `deleted_at TIMESTAMPTZ` — ещё и время (для аудита, очистки старых записей, восстановления).
- `updated_at` обновляется, потому что сущность изменилась.
- Фильтр `deleted_at IS NULL` — защита от race condition: если параллельно кто-то удалил, `RowsAffected() == 0`.

**CS-8. Возврат из функции — через переменную.**

Промежуточный результат сохраняем в переменную с говорящим именем, потом возвращаем. Не возвращаем длинные выражения inline.

**Правильно:**
```go
resp := protoExerciseFromDomain(exercise)
return resp, nil
```

```go
created, err := ModelToDomain(m)
if err != nil {
    return domain.Exercise{}, fmt.Errorf("exercise %s: %w", m.ID, err)
}
return created, nil
```

**Неправильно (для длинных выражений):**
```go
return protoExerciseFromDomain(exercise), nil
```
и
```go
return ModelToDomain(m)
```

**Почему так:**
- **Читаемость.** Переменная с именем (`resp`, `created`, `updated`) говорит, что получилось. Inline выражение надо разбирать.
- **Отладка.** Можно поставить breakpoint на строку `resp := ...` и посмотреть значение до возврата.
- **Единообразие.** Все методы во всех слоях (`usecases`, `repository`, `grpc`) используют одинаковый паттерн.

**Имена переменных:**
- `resp` — для ответа gRPC-хендлера.
- `created` — для результата `Create`.
- `updated` — для результата `Update`.
- `fetched` / `exercise` / `list` — для результата `Get`.

**Исключение:** очень короткие и очевидные случаи — допустимо inline. Например, `return nil, nil` или `return err`. Границу определяет разработчик: если выражение короче 30 символов и очевидно — inline не вредит.

**CS-9. Комментарий пакета — один раз, в правильном месте.**

Комментарий пакета пишется **один раз** на пакет. Go/godoc берёт его из **любого** файла пакета, где он есть, и показывает как описание всего пакета.

**Правило:**
1. **Если комментарий уже есть** — переписываем там же, не двигаем файл ради эстетики.
2. **Если нет** — кладём в «представительный» файл: где основная логика пакета (`server.go`, `repository.go`, `health.go`).
3. **Не дублируем** в каждом файле пакета — только в одном.

**Формат:** `// Package <имя> ...` — по конвенции Go, чтобы godoc правильно относил комментарий.

**Что описывать:** весь пакет, не файл. Если в `domain` лежат сущности, VO и ошибки — комментарий перечисляет всё, а не только «ошибки» (частая ошибка — комментарий писался под первый файл и не обновлялся).

**Правильно:**
```go
// Package domain — доменная модель Exercises-сервиса:
// сущности, value objects и ошибки.
package domain
```

**Неправильно:**
```go
// Package domain — доменные ошибки Exercises-сервиса.
package domain
// (а в пакете ещё Exercise, VO, ApplyPatch — комментарий вводит в заблуждение)
```

**Исключение:** `package main` — не пишем `Package main`. Пишем описательный текст: `// Точка входа <service>-сервиса.`

**CS-10. Проверки соответствия интерфейсам на этапе компиляции.**

Для реализаций портов приложения и gRPC-серверов добавляем явную проверку на этапе компиляции.

```go
var _ ports.Repository = (*Repository)(nil)
```

Проверку размещаем рядом с объявлением типа. Если реализация приходит из другого пакета и выбирается в bootstrap, размещаем проверку в bootstrap.

#### Шаблоны `.env.example` сервисов

Группируем переменные по назначению. Секции оформляем заголовками
`# --- Название ---` и отделяем пустой строкой. Комментарии пишем
по-русски там, где нужно пояснить формат или назначение значения.

Общий порядок секций — входящий gRPC, HTTP, исходящий gRPC,
Circuit Breaker, Retry, хранилища и настройки сервиса, логирование.
Включаем только секции, которые использует сервис. Порт, reflection
и серверный TLS размещаем во входящем gRPC, а адреса зависимостей,
таймаут и клиентский TLS — в исходящем gRPC.

Сервисный `.env` использует тот же порядок ключей, что и `.env.example`.
Секреты и значения конкретного окружения задаём в `.env`.

## Последствия

**Плюсы:**
- Единый стиль во всех сервисах — легче читать, легче переключаться.
- Правила явные — не надо каждый раз решать «а как тут назвать».
- При добавлении нового сервиса — просто следуем конвенциям.

**Минусы:**
- Правила не автоматизированы — держатся на дисциплине и ревью.

**Когда пересмотреть:**
- Если правило окажется неудобным на практике — обсудить и изменить.
- Если появятся инструменты автопроверки (линтеры) — добавить правила в CI.

## Что делать

**Новые сервисы (Habits, Workouts, Leaderboard):** следуют этим конвенциям с самого начала.

**Exercises — ✅ сделан по конвенциям** (этот ADR писался параллельно с Exercises). Суффикс `Raw`, `Scan(row)` на модели, вложенный стиль ошибок, `ModelToDomain` с id, `domainUUIDFromString(raw)` — всё применено.

**Auth и Profiles — ✅ приведены к конвенциям.** Что было сделано:

- Auth: суффикс `Str` в параметрах usecase (`emailStr`, `fullNameStr`) → `Raw` (N-3).
- Profiles: `domainUUIDFromString(raw string)` принимает строку с идентификатором пользователя (N-1).
- Profiles: порядок методов `ports.Repository` выровнен по CRUD-alphabetical (N-2).
- Auth и Profiles: inline-скан → `Scan(row)` на модели (CS-3).
- Auth и Profiles: обёртка `ModelToDomain` с id записи (CS-4).
- Auth и Profiles: возврат через переменную (CS-8).
- Auth и Profiles: package-комментарий — один раз, в представительном файле (CS-9).

**Мапперы gRPC (N-1):** соглашение применено в Auth, Profiles, Exercises, Habits и Workouts.

## Связанные решения

- [ADR-007: Известные проблемы](007-known-issues.md) — список известных багов и tech debt.
- [ADR-009: Карта зависимостей](009-service-dependencies.md) — что есть в проекте.
- [ADR-010: Общие инфраструктурные пакеты](010-shared-infrastructure-packages.md) — что выносим в `pkg/`.
