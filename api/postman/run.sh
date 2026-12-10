#!/usr/bin/env bash
set -euo pipefail

# Прогоняет все Postman-коллекции по порядку против Docker-стека.
# Требует, чтобы стек был запущен: task docker-up
#
# Использование:
#   ./api/postman/run.sh              # весь набор
#   ./api/postman/run.sh habits       # только Habits (Setup всё равно прогонится)
#   ./api/postman/run.sh setup habits # выборочно, в указанном порядке

ENV="api/postman/env.json"

# Первый запуск: env.json ещё нет — создаём из шаблона.
if [ ! -f "$ENV" ]; then
    echo "→ Creating $ENV from env.example.json"
    cp "api/postman/env.example.json" "$ENV"
fi

# При полном прогоне Setup идёт первым и сохраняет access-токены в env.
# Auth входит заново, чтобы login, refresh и logout использовали один cookie jar.
# rate_limit в конце: он создаёт нагрузку на /login, остальным тестам это
# не нужно, а после остальных он уже ничего не сломает.
ALL=(setup auth profiles exercises habits workouts leaderboard rate_limit)

# Если аргументы переданы — берём их, иначе весь набор.
if [ "$#" -gt 0 ]; then
    ORDER=("$@")
else
    ORDER=("${ALL[@]}")
fi

# Проверка, что стек жив (Gateway отвечает на /health).
if ! curl -sf -o /dev/null "http://localhost:8081/health"; then
    echo "❌ Gateway недоступен на http://localhost:8081"
    echo "   Запусти: task docker-up"
    exit 1
fi

# Прогон по порядку.
for name in "${ORDER[@]}"; do
    if [ "$name" = "leaderboard" ]; then
        echo "→ Ожидание готовности Leaderboard"
        for attempt in $(seq 1 120); do
            if docker compose --env-file .env -f infra/compose.app.yml \
                exec -T leaderboard curl -fsS --max-time 1 \
                http://127.0.0.1:8080/ready >/dev/null 2>&1; then
                break
            fi
            if [ "$attempt" -eq 120 ]; then
                echo "❌ Leaderboard не подготовил рейтинг" >&2
                exit 1
            fi
            sleep 1
        done
    fi
    file="api/postman/${name}_collection.json"

    if [ ! -f "$file" ]; then
        echo "❌ Не найдено: $file"
        exit 1
    fi

    echo ""
    echo "→ ${name}"
    npx newman run "$file" -e "$ENV" --export-environment "$ENV" --reporters cli
done

echo ""
echo "✅ Все коллекции прошли"
