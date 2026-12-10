# ADR-002: user_workout_score

## Контекст

В монолите поле `app.users.user_workout_score` — денормализация. Пересчитывалось при каждом изменении тренировки:

```sql
UPDATE app.users
SET user_workout_score = (
    SELECT COALESCE(SUM(workout_score), 0)
    FROM app.workouts
    WHERE user_id = $1 AND status = 'completed'
)
```

Триггеры пересчёта:

- завершение/изменение workout exercise (`recalculateScore`)
- патч тренировки (`PatchWorkout`)
- удаление тренировки (`DeleteWorkout`)

Транзакции вокруг этих операций **не было** — то есть в монолите уже существовал риск рассинхрона `workout_score` и `user_workout_score`.

В микросервисах `workouts` и `profiles` — разные БД. Прямой `SELECT ... FROM workouts` из Profiles **невозможен**.

## Решение

`user_workout_score` **не хранится как отдельное поле** ни в одном сервисе.

- **Источник истины:** таблица `workouts` (в Workouts-сервисе).
- **Вычисление.** Workouts по запросу суммирует `workout_score` завершённых тренировок пользователя с `deleted_at IS NULL`. Если таких тренировок нет, результат равен нулю.
- **HTTP-ответ.** В `GET /users/me` Gateway параллельно вызывает `Profiles.GetMyProfile` и `Workouts.GetUserScore`. Оба сервиса получают ID текущего пользователя из gRPC metadata. Gateway объединяет профиль и очки в одном ответе.
- **Доступность очков.** При успешном ответе Workouts Gateway добавляет `workout_score` и `workout_score_available: true`, в том числе при нулевой сумме. При ошибке Workouts Gateway возвращает профиль с `200 OK`, `workout_score: 0` и `workout_score_available: false`. Серверная ошибка Profiles приводит к `503`.

**Никаких событий `workout.completed` в Profiles.** Никаких distributed-транзакций.

## Последствия

**Плюсы:**

- Нет дрейфа: score всегда вычисляется из источника истины.
- Нет eventual consistency между сервисами.
- Нет межсервисных транзакций.
- Простота: один SQL-запрос в Workouts.
- Логика совпадает с монолитом (SUM по завершённым).

**Минусы:**

- `GET /users/me` делает два параллельных gRPC-вызова. Время их выполнения определяется более долгим из двух вызовов.
- Workouts суммирует очки при каждом запросе. Для поиска тренировок есть частичный индекс `(user_id, status)` по строкам с `deleted_at IS NULL`.

**Когда пересмотреть:**

- Если `GET /users/me` станет горячим (десятки RPS на пользователя) — кэш в Redis на 30–60 секунд или event-driven кэш в Profiles.
- Если пользователей станет очень много и SUM начнёт тормозить — материализованное представление или инкрементальное обновление через события.

## Связанные решения

- [ADR-003: Транзакции](003-transactions.md) — прямое следствие этого ADR.
