package habits

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/habits"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

var validate = validator.New()

// GetHabitsHandler возвращает список привычек пользователя со стриками.
//
// @Summary Получить список привычек
// @Description Если привычек нет, возвращается пустой массив.
// @ID listHabits
// @Tags Habits
// @Produce json
// @Security BearerAuth
// @Success 200 {array} HabitResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении привычек"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении привычек"
// @Router /habits [get]
func GetHabitsHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		resp, err := habitsClient.GetHabits(r.Context())
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToHabitListResponse(resp))
	}
}

// GetHabitHandler возвращает привычку по id.
//
// @Summary Получить привычку
// @ID getHabit
// @Tags Habits
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Success 200 {object} HabitResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор привычки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении привычки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении привычки"
// @Router /habits/{habitId} [get]
func GetHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")

		resp, err := habitsClient.GetHabit(r.Context(), id)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToHabitResponse(resp))
	}
}

// CreateHabitHandler создаёт новую привычку.
//
// @Summary Создать привычку
// @ID createHabit
// @Tags Habits
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param habit body CreateHabitRequest true "Название и необязательное описание привычки"
// @Success 201 {object} HabitResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный JSON или поля привычки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 409 {object} httputil.ErrorResponse "Привычка с таким названием уже существует"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при создании привычки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при создании привычки"
// @Router /habits [post]
func CreateHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req CreateHabitRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := habitsClient.CreateHabit(r.Context(), createRequestToProto(req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusCreated, protoToHabitResponse(resp))
	}
}

// PatchHabitHandler применяет патч к привычке.
//
// @Summary Обновить привычку
// @Description Пропущенное поле и null сохраняют прежнее значение. Пустая строка в description очищает описание.
// @ID patchHabit
// @Tags Habits
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Param habit body PatchHabitRequest true "Изменения привычки"
// @Success 200 {object} HabitResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор, JSON или поля привычки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 409 {object} httputil.ErrorResponse "Привычка с таким названием уже существует"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении привычки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении привычки"
// @Router /habits/{habitId} [patch]
func PatchHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")

		var req PatchHabitRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := habitsClient.PatchHabit(r.Context(), patchRequestToProto(id, req))
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToHabitResponse(resp))
	}
}

// DeleteHabitHandler помечает привычку удалённой.
//
// @Summary Удалить привычку
// @Description Ответ 204 также возвращается, если привычка уже удалена или отсутствует.
// @ID deleteHabit
// @Tags Habits
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Success 204 "Привычка удалена"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор привычки"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при удалении привычки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при удалении привычки"
// @Router /habits/{habitId} [delete]
func DeleteHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")

		if err := habitsClient.DeleteHabit(r.Context(), id); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// CompleteHabitHandler отмечает выполнение привычки на дату.
//
// @Summary Отметить выполнение привычки
// @Description По умолчанию используется сегодня по UTC. Можно указать дату до семи дней назад включительно. Повторная отметка на ту же дату возвращает 204.
// @ID completeHabit
// @Tags Habits
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Param completion body CompleteHabitRequest false "Дата выполнения"
// @Success 204 "Выполнение отмечено"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор, JSON или дата"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при отметке выполнения"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при отметке выполнения"
// @Router /habits/{habitId}/complete [post]
func CompleteHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")

		var req CompleteHabitRequest
		if r.ContentLength > 0 {
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				httputil.SendError(w, http.StatusBadRequest, "invalid request body")
				return
			}
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		if err := habitsClient.CompleteHabit(r.Context(), completeRequestToProto(id, req)); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// UncompleteHabitHandler снимает отметку выполнения привычки.
//
// @Summary Снять отметку выполнения привычки
// @Description По умолчанию используется сегодня по UTC. Можно указать дату до семи дней назад включительно. Ответ 204 возвращается и при отсутствии отметки на указанную дату.
// @ID uncompleteHabit
// @Tags Habits
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Param completion body UncompleteHabitRequest false "Дата выполнения"
// @Success 204 "Отметка снята"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор, JSON или дата"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при снятии отметки"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при снятии отметки"
// @Router /habits/{habitId}/complete [delete]
func UncompleteHabitHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")

		var req UncompleteHabitRequest
		if r.ContentLength > 0 {
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				httputil.SendError(w, http.StatusBadRequest, "invalid request body")
				return
			}
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		if err := habitsClient.UncompleteHabit(r.Context(), uncompleteRequestToProto(id, req)); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// GetCompletionsHandler возвращает историю выполнений за период.
//
// @Summary Получить историю выполнений
// @Description Границы периода включительные. Если выполнений за период нет, возвращается пустой массив.
// @ID listHabitCompletions
// @Tags Habits
// @Produce json
// @Security BearerAuth
// @Param habitId path string true "Идентификатор привычки" Format(uuid)
// @Param from query string false "Начало периода. По умолчанию за 30 дней до to" Format(date)
// @Param to query string false "Конец периода. По умолчанию сегодня по UTC" Format(date)
// @Success 200 {array} CompletionResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор, дата или порядок границ периода"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Привычка не найдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении истории"
// @Failure 503 {object} httputil.ErrorResponse "Сервис привычек временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса привычек"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении истории"
// @Router /habits/{habitId}/completions [get]
func GetCompletionsHandler(habitsClient ports.HabitsClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "habitId")
		from := r.URL.Query().Get("from")
		to := r.URL.Query().Get("to")

		req := &habits.GetCompletionsRequest{
			Id:   id,
			From: from,
			To:   to,
		}

		resp, err := habitsClient.GetCompletions(r.Context(), req)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToCompletionListResponse(resp))
	}
}
