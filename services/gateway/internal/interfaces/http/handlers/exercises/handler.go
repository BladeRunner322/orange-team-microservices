package exercises

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

var validate = validator.New()

// GetExercisesHandler возвращает список активных упражнений.
//
// @Summary Получить каталог упражнений
// @Description Если активных упражнений нет, возвращается пустой массив.
// @ID listExercises
// @Tags Exercises
// @Produce json
// @Security BearerAuth
// @Success 200 {array} ExerciseResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении каталога"
// @Failure 503 {object} httputil.ErrorResponse "Сервис упражнений временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса упражнений"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении каталога"
// @Router /exercises [get]
func GetExercisesHandler(exercisesClient ports.ExercisesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		resp, err := exercisesClient.GetExercises(r.Context())
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToExerciseListResponse(resp))
	}
}

// GetExerciseHandler возвращает упражнение по id.
//
// @Summary Получить упражнение
// @Description По идентификатору доступны и удалённые упражнения. У них is_deleted=true.
// @ID getExercise
// @Tags Exercises
// @Produce json
// @Security BearerAuth
// @Param exerciseId path string true "Идентификатор упражнения" Format(uuid)
// @Success 200 {object} ExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор упражнения"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Упражнение не найдено"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис упражнений временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса упражнений"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении упражнения"
// @Router /exercises/{exerciseId} [get]
func GetExerciseHandler(exercisesClient ports.ExercisesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "exerciseId")

		resp, err := exercisesClient.GetExercise(r.Context(), id)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToExerciseResponse(resp))
	}
}

// CreateExerciseHandler создаёт новое упражнение.
//
// @Summary Создать упражнение
// @Description Требуется роль admin.
// @ID createExercise
// @Tags Exercises
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param exercise body CreateExerciseRequest true "Данные нового упражнения"
// @Success 201 {object} ExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный JSON или поля упражнения"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 403 {object} httputil.ErrorResponse "Требуется роль admin"
// @Failure 409 {object} httputil.ErrorResponse "Название упражнения уже занято"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при создании упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис упражнений временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса упражнений"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при создании упражнения"
// @Router /exercises [post]
func CreateExerciseHandler(exercisesClient ports.ExercisesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req CreateExerciseRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := exercisesClient.CreateExercise(r.Context(), createRequestToProto(req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusCreated, protoToExerciseResponse(resp))
	}
}

// PatchExerciseHandler применяет патч к упражнению.
//
// @Summary Обновить упражнение
// @Description Требуется роль admin. Можно изменить название, описание и сложность. Пропущенное поле и поле со значением null сохраняют прежнее значение.
// @ID patchExercise
// @Tags Exercises
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param exerciseId path string true "Идентификатор упражнения" Format(uuid)
// @Param exercise body PatchExerciseRequest true "Изменения упражнения"
// @Success 200 {object} ExerciseResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор, JSON или поля упражнения"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 403 {object} httputil.ErrorResponse "Требуется роль admin"
// @Failure 404 {object} httputil.ErrorResponse "Упражнение не найдено или удалено"
// @Failure 409 {object} httputil.ErrorResponse "Название упражнения уже занято"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис упражнений временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса упражнений"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении упражнения"
// @Router /exercises/{exerciseId} [patch]
func PatchExerciseHandler(exercisesClient ports.ExercisesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "exerciseId")

		var req PatchExerciseRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := exercisesClient.PatchExercise(r.Context(), patchRequestToProto(id, req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToExerciseResponse(resp))
	}
}

// DeleteExerciseHandler помечает упражнение удалённым.
//
// @Summary Удалить упражнение
// @Description Требуется роль admin. Ответ 204 также возвращается, если упражнение уже удалено или отсутствует.
// @ID deleteExercise
// @Tags Exercises
// @Produce json
// @Security BearerAuth
// @Param exerciseId path string true "Идентификатор упражнения" Format(uuid)
// @Success 204 "Упражнение удалено"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор упражнения"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 403 {object} httputil.ErrorResponse "Требуется роль admin"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при удалении упражнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис упражнений временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса упражнений"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при удалении упражнения"
// @Router /exercises/{exerciseId} [delete]
func DeleteExerciseHandler(exercisesClient ports.ExercisesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "exerciseId")

		if err := exercisesClient.DeleteExercise(r.Context(), id); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}
