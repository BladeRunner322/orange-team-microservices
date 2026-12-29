package workouts

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

var validate = validator.New()

// GetWorkoutsHandler возвращает список тренировок текущего пользователя.
//
// @Summary Получить список тренировок
// @Description Если тренировок нет, возвращается пустой массив.
// @ID listWorkouts
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Success 200 {array} WorkoutResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении тренировок"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении тренировок"
// @Router /workouts [get]
func GetWorkoutsHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		resp, err := workoutsClient.GetWorkouts(r.Context())
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToWorkoutListResponse(resp))
	}
}

// CreateWorkoutHandler создаёт тренировку для текущего пользователя.
//
// @Summary Создать тренировку
// @Description Создаёт тренировку в статусе planned.
// @ID createWorkout
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Success 201 {object} WorkoutResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при создании тренировки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при создании тренировки"
// @Router /workouts [post]
func CreateWorkoutHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		resp, err := workoutsClient.CreateWorkout(r.Context())
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusCreated, protoToWorkoutResponse(resp))
	}
}

// GetWorkoutHandler возвращает тренировку по идентификатору.
//
// @Summary Получить тренировку
// @ID getWorkout
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Success 200 {object} WorkoutResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении тренировки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении тренировки"
// @Router /workouts/{workoutId} [get]
func GetWorkoutHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "workoutId")

		resp, err := workoutsClient.GetWorkout(r.Context(), id)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToWorkoutResponse(resp))
	}
}

// PatchWorkoutHandler обновляет переданные поля тренировки.
//
// @Summary Обновить тренировку
// @Description Пропущенные поля сохраняют прежние значения. status=null сохраняет статус.
// @Description Интенсивность можно установить, изменить или сбросить через intensity=null, только если итоговый статус тренировки — completed.
// @Description Один запрос может завершить тренировку и поставить оценку. Для завершения нужно хотя бы одно выполненное упражнение.
// @Description Если передано intensity и итоговый статус отличается от completed, возвращается 400.
// @ID patchWorkout
// @Tags Workouts
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Param workout body PatchWorkoutRequest true "Изменения статуса и интенсивности"
// @Success 200 {object} WorkoutResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный запрос или недопустимое изменение тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка не найдена"
// @Failure 409 {object} httputil.ErrorResponse "Конфликт параллельного обновления"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении тренировки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении тренировки"
// @Router /workouts/{workoutId} [patch]
func PatchWorkoutHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "workoutId")

		var req PatchWorkoutRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := workoutsClient.PatchWorkout(r.Context(), patchRequestToProto(id, req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToWorkoutResponse(resp))
	}
}

// DeleteWorkoutHandler помечает тренировку удалённой.
//
// @Summary Удалить тренировку
// @Description Ответ 204 также возвращается, если доступной для удаления тренировки с таким идентификатором нет.
// @ID deleteWorkout
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Success 204 "Тренировка удалена"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при удалении тренировки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при удалении тренировки"
// @Router /workouts/{workoutId} [delete]
func DeleteWorkoutHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "workoutId")

		if err := workoutsClient.DeleteWorkout(r.Context(), id); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}
