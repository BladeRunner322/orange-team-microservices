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
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

func TestRefreshLeaderboard_Execute(t *testing.T) {
	ctx := context.Background()
	kind := domain.PeriodWeekly
	const limit = 10

	t.Run("присваивает места и сохраняет готовый топ", func(t *testing.T) {
		firstID, secondID := uuid.New(), uuid.New()
		client := &mockWorkoutsClient{
			scores: []ports.UserScore{
				{UserID: firstID, Score: 120},
				{UserID: secondID, Score: 90},
			},
		}
		repo := &mockRepository{}
		uc := NewRefreshLeaderboard(client, repo, limit, logger.NewTestLogger())

		before := time.Now()
		err := uc.Execute(ctx, kind)
		after := time.Now()

		require.NoError(t, err)
		top, ok := repo.Get(kind)
		require.True(t, ok)

		assert.Equal(t, limit, client.gotLimit)
		assert.Equal(t, client.gotPeriod, top.Period())
		assert.False(t, client.gotPeriod.Start().After(after))
		assert.True(t, client.gotPeriod.End().After(before))
		assert.False(t, top.UpdatedAt().Before(before))
		assert.False(t, top.UpdatedAt().After(after))

		entries := top.Entries()
		require.Len(t, entries, 2)
		assert.Equal(t, 1, entries[0].Rank().Int())
		assert.Equal(t, firstID, entries[0].UserID())
		assert.Equal(t, 120, entries[0].Score().Int())
		assert.Equal(t, 2, entries[1].Rank().Int())
		assert.Equal(t, secondID, entries[1].UserID())
		assert.Equal(t, 90, entries[1].Score().Int())
	})

	t.Run("сохраняет готовый пустой топ", func(t *testing.T) {
		repo := &mockRepository{}
		uc := NewRefreshLeaderboard(&mockWorkoutsClient{}, repo, limit, logger.NewTestLogger())

		err := uc.Execute(ctx, kind)

		require.NoError(t, err)
		top, ok := repo.Get(kind)
		require.True(t, ok)
		assert.Empty(t, top.Entries())
	})

	t.Run("при ошибке Workouts сохраняет предыдущий топ", func(t *testing.T) {
		now := time.Now().UTC()
		period, err := kind.Bounds(now)
		require.NoError(t, err)

		previous := domain.NewLeaderboard(period, now, nil)
		repo := &mockRepository{}
		repo.Save(kind, previous)

		workoutsErr := errors.New("workouts unavailable")
		client := &mockWorkoutsClient{err: workoutsErr}
		uc := NewRefreshLeaderboard(client, repo, limit, logger.NewTestLogger())

		err = uc.Execute(ctx, kind)

		require.ErrorIs(t, err, workoutsErr)
		top, ok := repo.Get(kind)
		require.True(t, ok)
		assert.Equal(t, previous, top)
	})

	t.Run("при невалидных очках не сохраняет частичный топ", func(t *testing.T) {
		client := &mockWorkoutsClient{
			scores: []ports.UserScore{
				{UserID: uuid.New(), Score: 120},
				{UserID: uuid.New(), Score: 0},
			},
		}
		repo := &mockRepository{}
		uc := NewRefreshLeaderboard(client, repo, limit, logger.NewTestLogger())

		err := uc.Execute(ctx, kind)

		require.ErrorIs(t, err, domain.ErrInvalidScore)
		_, ok := repo.Get(kind)
		assert.False(t, ok)
	})

	t.Run("отклоняет неизвестный вид периода", func(t *testing.T) {
		uc := NewRefreshLeaderboard(nil, &mockRepository{}, limit, logger.NewTestLogger())

		err := uc.Execute(ctx, domain.PeriodKind("yearly"))

		assert.ErrorIs(t, err, domain.ErrInvalidPeriodKind)
	})
}
