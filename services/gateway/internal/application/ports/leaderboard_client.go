package ports

import (
	"context"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
)

// LeaderboardClientInterface — контракт gRPC-клиента к сервису Leaderboard.
type LeaderboardClientInterface interface {
	GetDaily(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error)
	GetWeekly(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error)
	GetMonthly(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error)
	Close()
}
