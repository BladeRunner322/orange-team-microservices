package leaderboard

import (
	"context"
	"net/http"

	leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

// GetDailyHandler возвращает дневной рейтинг.
func GetDailyHandler(leaderboardClient ports.LeaderboardClientInterface) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetDaily)
}

// GetWeeklyHandler возвращает недельный рейтинг.
func GetWeeklyHandler(leaderboardClient ports.LeaderboardClientInterface) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetWeekly)
}

// GetMonthlyHandler возвращает месячный рейтинг.
func GetMonthlyHandler(leaderboardClient ports.LeaderboardClientInterface) http.HandlerFunc {
	return getLeaderboardHandler(leaderboardClient.GetMonthly)
}

// getLeaderboardHandler получает рейтинг выбранного периода и записывает HTTP-ответ.
func getLeaderboardHandler(
	getLeaderboard func(context.Context) (*leaderboardpb.GetLeaderboardResponse, error),
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		resp, err := getLeaderboard(r.Context())
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusOK, protoToLeaderboardResponse(resp))
	}
}
