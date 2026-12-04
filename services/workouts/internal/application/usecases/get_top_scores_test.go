package usecases

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/domain"
)

func TestGetTopScores_Execute(t *testing.T) {
	ctx := context.Background()
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 0, 1)
	const limit = 10

	t.Run("передаёт параметры и возвращает топ в порядке репозитория", func(t *testing.T) {
		want := []ports.UserScore{
			{UserID: uuid.New(), Score: 120},
			{UserID: uuid.New(), Score: 90},
		}
		repo := newMockWorkoutRepository()
		repo.getTopScoresFunc = func(_ context.Context, gotStart time.Time, gotEnd time.Time, gotLimit int) ([]ports.UserScore, error) {
			assert.Equal(t, start, gotStart)
			assert.Equal(t, end, gotEnd)
			assert.Equal(t, limit, gotLimit)
			return want, nil
		}

		uc := NewGetTopScores(repo, logger.NewTestLogger())
		got, err := uc.Execute(ctx, start, end, limit)

		require.NoError(t, err)
		assert.Equal(t, want, got)
	})

	t.Run("отклоняет неверные параметры до обращения к репозиторию", func(t *testing.T) {
		tests := []struct {
			name  string
			start time.Time
			end   time.Time
			limit int
			err   error
		}{
			{"начало не задано", time.Time{}, end, limit, domain.ErrInvalidScorePeriod},
			{"конец не задан", start, time.Time{}, limit, domain.ErrInvalidScorePeriod},
			{"пустой интервал", start, start, limit, domain.ErrInvalidScorePeriod},
			{"конец раньше начала", end, start, limit, domain.ErrInvalidScorePeriod},
			{"нулевой лимит", start, end, 0, domain.ErrInvalidTopLimit},
			{"отрицательный лимит", start, end, -1, domain.ErrInvalidTopLimit},
		}

		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				repo := newMockWorkoutRepository()
				repo.getTopScoresFunc = func(context.Context, time.Time, time.Time, int) ([]ports.UserScore, error) {
					t.Fatal("репозиторий вызван с неверными параметрами")
					return nil, nil
				}

				uc := NewGetTopScores(repo, logger.NewTestLogger())
				_, err := uc.Execute(ctx, tt.start, tt.end, tt.limit)

				assert.ErrorIs(t, err, tt.err)
			})
		}
	})

	t.Run("сохраняет исходную ошибку репозитория", func(t *testing.T) {
		repoErr := errors.New("repository unavailable")
		repo := newMockWorkoutRepository()
		repo.err = repoErr

		uc := NewGetTopScores(repo, logger.NewTestLogger())
		_, err := uc.Execute(ctx, start, end, limit)

		assert.ErrorIs(t, err, repoErr)
	})
}
