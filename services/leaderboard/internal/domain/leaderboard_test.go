package domain

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewLeaderboard(t *testing.T) {
	updatedAt := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	period, err := PeriodDaily.Bounds(updatedAt)
	require.NoError(t, err)

	first := NewLeaderboardEntry(Rank(1), uuid.New(), Score(120))
	second := NewLeaderboardEntry(Rank(2), uuid.New(), Score(90))

	t.Run("сохраняет период, время обновления и порядок строк", func(t *testing.T) {
		top := NewLeaderboard(period, updatedAt, []LeaderboardEntry{first, second})

		assert.Equal(t, period, top.Period())
		assert.Equal(t, updatedAt, top.UpdatedAt())
		assert.Equal(t, []LeaderboardEntry{first, second}, top.Entries())
	})

	t.Run("принимает пустой топ", func(t *testing.T) {
		top := NewLeaderboard(period, updatedAt, nil)

		assert.Equal(t, period, top.Period())
		assert.Equal(t, updatedAt, top.UpdatedAt())
		assert.Empty(t, top.Entries())
	})

	t.Run("копирует входной срез", func(t *testing.T) {
		entries := []LeaderboardEntry{first, second}
		top := NewLeaderboard(period, updatedAt, entries)

		entries[0] = second

		assert.Equal(t, []LeaderboardEntry{first, second}, top.Entries())
	})

	t.Run("возвращает копию среза", func(t *testing.T) {
		top := NewLeaderboard(period, updatedAt, []LeaderboardEntry{first, second})
		entries := top.Entries()

		entries[0] = second

		assert.Equal(t, []LeaderboardEntry{first, second}, top.Entries())
	})
}
