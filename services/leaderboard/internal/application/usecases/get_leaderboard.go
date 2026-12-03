package usecases

import (
	"context"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

type GetLeaderboard struct {
	repo   ports.Repository
	logger *logger.Logger
}

func NewGetLeaderboard(
	repo ports.Repository,
	log *logger.Logger,
) *GetLeaderboard {
	return &GetLeaderboard{
		repo:   repo,
		logger: log,
	}
}

// Execute возвращает готовый топ за текущий период указанного вида.
func (uc *GetLeaderboard) Execute(ctx context.Context, kind domain.PeriodKind) (domain.Leaderboard, error) {
	log := uc.logger.With("operation", "GetLeaderboard", "period_kind", string(kind))

	currentPeriod, err := kind.Bounds(time.Now())
	if err != nil {
		log.Warn("invalid leaderboard period kind", "error", err)
		return domain.Leaderboard{}, err
	}

	top, ok := uc.repo.Get(kind)
	if !ok {
		return domain.Leaderboard{}, domain.ErrLeaderboardUnavailable
	}

	period := top.Period()
	if !period.Start().Equal(currentPeriod.Start()) ||
		!period.End().Equal(currentPeriod.End()) {
		return domain.Leaderboard{}, domain.ErrLeaderboardUnavailable
	}

	return top, nil
}
