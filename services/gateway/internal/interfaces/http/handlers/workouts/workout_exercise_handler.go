package workouts

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"

	workoutspb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/workouts"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

// CreateWorkoutExerciseHandler добавляет упражнение в тренировку.
//
// @Summary Добавить упражнение в тренировку
// @Description Для упражнения типа weight нужны weight, sets и reps, для типа duration — только duration. Указать completed=true можно в тренировке со статусом in_progress.
// @ID createWorkoutExercise
// @Tags Workouts
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Param exercise body CreateWorkoutExerciseRequest true "Упражнение из каталога и параметры выполнения"
// @Success 201 {object} WorkoutExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный запрос или недопустимое изменение тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка не найдена"
// @Failure 409 {object} httputil.ErrorResponse "Конфликт параллельного обновления"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при добавлении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при добавлении упражнения"
// @Router /workouts/{workoutId}/exercises [post]
func CreateWorkoutExerciseHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		workoutID := chi.URLParam(r, "workoutId")

		var req CreateWorkoutExerciseRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := workoutsClient.CreateWorkoutExercise(r.Context(), createWorkoutExerciseRequestToProto(workoutID, req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusCreated, protoToWorkoutExerciseResponse(resp))
	}
}

// GetWorkoutExercisesHandler возвращает список упражнений тренировки.
//
// @Summary Получить упражнения тренировки
// @Description Если в тренировке нет упражнений, возвращается пустой массив.
// @ID listWorkoutExercises
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Success 200 {array} WorkoutExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении упражнений тренировки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении упражнений тренировки"
// @Router /workouts/{workoutId}/exercises [get]
func GetWorkoutExercisesHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		workoutID := chi.URLParam(r, "workoutId")

		resp, err := workoutsClient.GetWorkoutExercises(r.Context(), workoutID)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToWorkoutExerciseListResponse(resp))
	}
}

// PatchWorkoutExerciseHandler обновляет переданные поля упражнения в тренировке.
//
// @Summary Обновить упражнение в тренировке
// @Description Пропущенные поля и null сохраняют прежние значения. Обновляются параметры, применимые к типу упражнения. Указать completed=true можно в тренировке со статусом in_progress.
// @ID patchWorkoutExercise
// @Tags Workouts
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Param exerciseId path string true "Идентификатор записи упражнения в тренировке" Format(uuid)
// @Param exercise body PatchWorkoutExerciseRequest true "Изменения параметров и отметки выполнения"
// @Success 200 {object} WorkoutExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный запрос или недопустимое изменение тренировки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка или запись упражнения не найдена"
// @Failure 409 {object} httputil.ErrorResponse "Конфликт параллельного обновления"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении упражнения"
// @Router /workouts/{workoutId}/exercises/{exerciseId} [patch]
func PatchWorkoutExerciseHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		workoutID := chi.URLParam(r, "workoutId")
		workoutExerciseID := chi.URLParam(r, "exerciseId")

		var req PatchWorkoutExerciseRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := workoutsClient.PatchWorkoutExercise(r.Context(), patchWorkoutExerciseRequestToProto(workoutID, workoutExerciseID, req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToWorkoutExerciseResponse(resp))
	}
}

// DeleteWorkoutExerciseHandler удаляет упражнение из тренировки.
//
// @Summary Удалить упражнение из тренировки
// @Description В доступной для редактирования тренировке повторное удаление записи возвращает 204.
// @ID deleteWorkoutExercise
// @Tags Workouts
// @Produce json
// @Security BearerAuth
// @Param workoutId path string true "Идентификатор тренировки" Format(uuid)
// @Param exerciseId path string true "Идентификатор записи упражнения в тренировке" Format(uuid)
// @Success 204 "Упражнение удалено из тренировки"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор или тренировка недоступна для редактирования"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Тренировка не найдена"
// @Failure 409 {object} httputil.ErrorResponse "Конфликт параллельного обновления"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при удалении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис тренировок временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса тренировок"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при удалении упражнения"
// @Router /workouts/{workoutId}/exercises/{exerciseId} [delete]
func DeleteWorkoutExerciseHandler(workoutsClient ports.WorkoutsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		req := &workoutspb.DeleteWorkoutExerciseRequest{
			WorkoutId:         chi.URLParam(r, "workoutId"),
			WorkoutExerciseId: chi.URLParam(r, "exerciseId"),
		}

		if err := workoutsClient.DeleteWorkoutExercise(r.Context(), req); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}
