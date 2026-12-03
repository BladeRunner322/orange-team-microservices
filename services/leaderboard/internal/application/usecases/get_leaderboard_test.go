package usecases

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

func TestGetLeaderboard_Execute(t *testing.T) {
	ctx := context.Background()
	kind := domain.PeriodWeekly

	t.Run("возвращает готовый топ за текущий период", func(t *testing.T) {
		now := time.Now().UTC()
		period, err := kind.Bounds(now)
		require.NoError(t, err)

		rank, err := domain.NewRank(1)
		require.NoError(t, err)
		score, err := domain.NewScore(120)
		require.NoError(t, err)

		entry := domain.NewLeaderboardEntry(rank, uuid.New(), score)
		top := domain.NewLeaderboard(period, now, []domain.LeaderboardEntry{entry})

		repo := &mockRepository{}
		repo.Save(kind, top)

		uc := NewGetLeaderboard(repo, logger.NewTestLogger())
		result, err := uc.Execute(ctx, kind)

		require.NoError(t, err)
		assert.Equal(t, top, result)
	})

	t.Run("возвращает готовый пустой топ", func(t *testing.T) {
		now := time.Now().UTC()
		period, err := kind.Bounds(now)
		require.NoError(t, err)

		repo := &mockRepository{}
		repo.Save(kind, domain.NewLeaderboard(period, now, nil))

		uc := NewGetLeaderboard(repo, logger.NewTestLogger())
		result, err := uc.Execute(ctx, kind)

		require.NoError(t, err)
		assert.Empty(t, result.Entries())
	})

	t.Run("топ ещё не сохранён", func(t *testing.T) {
		uc := NewGetLeaderboard(&mockRepository{}, logger.NewTestLogger())

		_, err := uc.Execute(ctx, kind)

		assert.ErrorIs(t, err, domain.ErrLeaderboardUnavailable)
	})

	t.Run("сохранён топ прошлого периода", func(t *testing.T) {
		lastWeek := time.Now().UTC().AddDate(0, 0, -7)
		period, err := kind.Bounds(lastWeek)
		require.NoError(t, err)

		repo := &mockRepository{}
		repo.Save(kind, domain.NewLeaderboard(period, lastWeek, nil))

		uc := NewGetLeaderboard(repo, logger.NewTestLogger())
		_, err = uc.Execute(ctx, kind)

		assert.ErrorIs(t, err, domain.ErrLeaderboardUnavailable)
	})

	t.Run("неизвестный вид периода", func(t *testing.T) {
		uc := NewGetLeaderboard(&mockRepository{}, logger.NewTestLogger())

		_, err := uc.Execute(ctx, domain.PeriodKind("yearly"))

		assert.ErrorIs(t, err, domain.ErrInvalidPeriodKind)
	})
}
