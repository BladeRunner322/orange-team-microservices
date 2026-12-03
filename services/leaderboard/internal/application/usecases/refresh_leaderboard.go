package usecases

import (
	"context"
	"fmt"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

type RefreshLeaderboard struct {
	workoutsClient ports.WorkoutsClient
	repo           ports.Repository
	limit          int
	logger         *logger.Logger
}

func NewRefreshLeaderboard(
	workoutsClient ports.WorkoutsClient,
	repo ports.Repository,
	limit int,
	log *logger.Logger,
) *RefreshLeaderboard {
	return &RefreshLeaderboard{
		workoutsClient: workoutsClient,
		repo:           repo,
		limit:          limit,
		logger:         log,
	}
}

// Execute обновляет топ за текущий период по данным Workouts.
func (uc *RefreshLeaderboard) Execute(ctx context.Context, kind domain.PeriodKind) error {
	log := uc.logger.With("operation", "RefreshLeaderboard", "period_kind", string(kind))

	period, err := kind.Bounds(time.Now())
	if err != nil {
		log.Warn("invalid leaderboard period kind", "error", err)
		return err
	}

	scores, err := uc.workoutsClient.GetTop(ctx, period, uc.limit)
	if err != nil {
		log.Error("failed to get top scores", "error", err)
		return fmt.Errorf("get top scores: %w", err)
	}

	entries := make([]domain.LeaderboardEntry, 0, len(scores))
	for i, userScore := range scores {
		rank, err := domain.NewRank(i + 1)
		if err != nil {
			return fmt.Errorf("create leaderboard rank: %w", err)
		}

		score, err := domain.NewScore(userScore.Score)
		if err != nil {
			return fmt.Errorf("create leaderboard score for user %s: %w", userScore.UserID, err)
		}

		entries = append(entries, domain.NewLeaderboardEntry(rank, userScore.UserID, score))
	}

	top := domain.NewLeaderboard(period, time.Now().UTC(), entries)
	uc.repo.Save(kind, top)

	return nil
}
