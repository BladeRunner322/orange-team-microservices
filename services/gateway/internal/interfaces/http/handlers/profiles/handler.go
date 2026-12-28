package profiles

import (
	"context"
	"encoding/json"
	"net/http"

	"golang.org/x/sync/errgroup"

	profilespb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/profiles"
	workoutspb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/workouts"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

// workoutScoreClient получает суммарный балл за тренировки текущего пользователя.
type workoutScoreClient interface {
	GetUserScore(ctx context.Context) (*workoutspb.GetUserScoreResponse, error)
}

var _ workoutScoreClient = (ports.WorkoutsClientInterface)(nil)

// GetUserHandler возвращает профиль текущего пользователя и балл за тренировки.
//
// @Summary Получить свой профиль
// @Description Если профиля ещё нет, он создаётся. Если не удалось получить балл за тренировки, профиль возвращается с workout_score_available=false.
// @ID getMyProfile
// @Tags Profiles
// @Produce json
// @Security BearerAuth
// @Success 200 {object} GetUserResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 503 {object} httputil.ErrorResponse "Не удалось получить профиль"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении профиля"
// @Router /users/me [get]
func GetUserHandler(profilesClient ports.ProfilesClientInterface, workoutsClient workoutScoreClient) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		group, ctx := errgroup.WithContext(r.Context())

		var profile *profilespb.UserProfile
		var score *workoutspb.GetUserScoreResponse

		group.Go(func() error {
			resp, err := profilesClient.GetMyProfile(ctx)
			if err != nil {
				return err
			}
			profile = resp
			return nil
		})

		group.Go(func() error {
			resp, err := workoutsClient.GetUserScore(ctx)
			if err == nil {
				score = resp
			}
			// Профиль можно вернуть и при недоступности Workouts.
			return nil
		})

		if err := group.Wait(); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			if code >= http.StatusInternalServerError {
				code = http.StatusServiceUnavailable
			}
			httputil.SendError(w, code, msg)
			return
		}

		dto := GetUserResponse{
			UserProfileResponse:   protoToUserProfileResponse(profile),
			WorkoutScore:          score.GetScore(),
			WorkoutScoreAvailable: score != nil,
		}
		httputil.SendJSON(w, http.StatusOK, dto)
	}
}

// PatchUserHandler применяет патч к профилю текущего пользователя.
//
// @Summary Обновить свой профиль
// @Description Пропущенное поле сохраняет прежнее значение, null сбрасывает поле, а переданное значение заменяет прежнее.
// @ID patchMyProfile
// @Tags Profiles
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param profile body PatchUserRequest true "Изменения профиля"
// @Success 200 {object} UserProfileResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный JSON или недопустимое значение поля"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Профиль не найден"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении профиля"
// @Failure 503 {object} httputil.ErrorResponse "Сервис профилей временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса профилей"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении профиля"
// @Router /users/me [patch]
func PatchUserHandler(profilesClient ports.ProfilesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req PatchUserRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		protoReq := patchRequestToProto(req)

		resp, err := profilesClient.PatchMyProfile(r.Context(), protoReq)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		dto := protoToUserProfileResponse(resp)
		httputil.SendJSON(w, http.StatusOK, dto)
	}
}

// DeleteUserHandler удаляет профиль текущего пользователя.
//
// @Summary Удалить свой профиль
// @ID deleteMyProfile
// @Tags Profiles
// @Produce json
// @Security BearerAuth
// @Success 204 "Профиль удалён"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Профиль не найден"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при удалении профиля"
// @Failure 503 {object} httputil.ErrorResponse "Сервис профилей временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса профилей"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при удалении профиля"
// @Router /users/me [delete]
func DeleteUserHandler(profilesClient ports.ProfilesClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := profilesClient.DeleteMyProfile(r.Context()); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}
