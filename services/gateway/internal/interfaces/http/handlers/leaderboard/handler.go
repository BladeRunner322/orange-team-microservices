package leaderboard

import (
	"context"
	"net/http"
	"time"

	leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

// accountNamesClient получает имена аккаунтов по их идентификаторам.
type accountNamesClient interface {
	GetAccountNames(ctx context.Context, userIDs []string) (map[string]string, error)
}

// GetDailyHandler возвращает дневной рейтинг.
//
// @Summary Дневной рейтинг
// @Description Возвращает снимок рейтинга за день. Если участников нет, entries содержит пустой массив. Если имя участника недоступно, full_name отсутствует.
// @ID getDailyLeaderboard
// @Tags Leaderboard
// @Produce json
// @Security BearerAuth
// @Success 200 {object} LeaderboardResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении рейтинга"
// @Failure 503 {object} httputil.ErrorResponse "Рейтинг временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания рейтинга"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении рейтинга"
// @Router /leaderboard/daily [get]
func GetDailyHandler(leaderboardClient ports.LeaderboardClientInterface, authClient accountNamesClient, namesTimeout time.Duration) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetDaily, authClient, namesTimeout)
}

// GetWeeklyHandler возвращает недельный рейтинг.
//
// @Summary Недельный рейтинг
// @Description Возвращает снимок рейтинга за неделю. Если участников нет, entries содержит пустой массив. Если имя участника недоступно, full_name отсутствует.
// @ID getWeeklyLeaderboard
// @Tags Leaderboard
// @Produce json
// @Security BearerAuth
// @Success 200 {object} LeaderboardResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении рейтинга"
// @Failure 503 {object} httputil.ErrorResponse "Рейтинг временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания рейтинга"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении рейтинга"
// @Router /leaderboard/weekly [get]
func GetWeeklyHandler(leaderboardClient ports.LeaderboardClientInterface, authClient accountNamesClient, namesTimeout time.Duration) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetWeekly, authClient, namesTimeout)
}

// GetMonthlyHandler возвращает месячный рейтинг.
//
// @Summary Месячный рейтинг
// @Description Возвращает снимок рейтинга за месяц. Если участников нет, entries содержит пустой массив. Если имя участника недоступно, full_name отсутствует.
// @ID getMonthlyLeaderboard
// @Tags Leaderboard
// @Produce json
// @Security BearerAuth
// @Success 200 {object} LeaderboardResponse
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении рейтинга"
// @Failure 503 {object} httputil.ErrorResponse "Рейтинг временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания рейтинга"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении рейтинга"
// @Router /leaderboard/monthly [get]
func GetMonthlyHandler(leaderboardClient ports.LeaderboardClientInterface, authClient accountNamesClient, namesTimeout time.Duration) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetMonthly, authClient, namesTimeout)
}

// getLeaderboardHandler получает рейтинг выбранного периода и записывает HTTP-ответ.
func getLeaderboardHandler(
	getLeaderboard func(context.Context) (*leaderboardpb.GetLeaderboardResponse, error),
	authClient accountNamesClient,
	namesTimeout time.Duration,
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		resp, err := getLeaderboard(ctx)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		dto := protoToLeaderboardResponse(resp)
		if len(dto.Entries) > 0 {
			userIDs := make([]string, 0, len(dto.Entries))
			for _, entry := range dto.Entries {
				userIDs = append(userIDs, entry.UserID)
			}

			namesCtx, cancel := context.WithTimeout(ctx, namesTimeout)
			names, err := authClient.GetAccountNames(namesCtx, userIDs)
			cancel()
			if err == nil {
				for i := range dto.Entries {
					dto.Entries[i].FullName = names[dto.Entries[i].UserID]
				}
			}
		}

		httputil.SendJSON(w, http.StatusOK, dto)
	}
}
