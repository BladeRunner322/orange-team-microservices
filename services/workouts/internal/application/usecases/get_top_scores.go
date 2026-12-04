package usecases

import (
	"context"
	"fmt"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/domain"
)

type GetTopScores struct {
	workoutRepo ports.WorkoutRepository
	logger      *logger.Logger
}

func NewGetTopScores(repo ports.WorkoutRepository, log *logger.Logger) *GetTopScores {
	return &GetTopScores{workoutRepo: repo, logger: log}
}

// Execute возвращает топ пользователей по сумме очков за указанный период.
func (uc *GetTopScores) Execute(ctx context.Context, start time.Time, end time.Time, limit int) ([]ports.UserScore, error) {
	log := uc.logger.With("operation", "GetTopScores")

	if start.IsZero() || end.IsZero() || !start.Before(end) {
		log.Warn("invalid score period", "start", start, "end", end)
		return nil, domain.ErrInvalidScorePeriod
	}

	if limit <= 0 {
		log.Warn("invalid top limit", "limit", limit)
		return nil, domain.ErrInvalidTopLimit
	}

	scores, err := uc.workoutRepo.GetTopScores(ctx, start, end, limit)
	if err != nil {
		log.Error("failed to get top scores", "error", err)
		return nil, fmt.Errorf("get top scores: %w", err)
	}

	return scores, nil
}
