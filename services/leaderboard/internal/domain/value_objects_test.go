package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPeriodKind_Bounds(t *testing.T) {
	tests := []struct {
		name  string
		kind  PeriodKind
		now   string
		start string
		end   string
	}{
		{
			name:  "день определяется после перевода в UTC",
			kind:  PeriodDaily,
			now:   "2026-12-01T01:00:00+03:00",
			start: "2026-11-30T00:00:00Z",
			end:   "2026-12-01T00:00:00Z",
		},
		{
			name:  "полночь UTC начинает новый день",
			kind:  PeriodDaily,
			now:   "2026-12-01T00:00:00Z",
			start: "2026-12-01T00:00:00Z",
			end:   "2026-12-02T00:00:00Z",
		},
		{
			name:  "воскресенье завершает неделю",
			kind:  PeriodWeekly,
			now:   "2026-12-06T23:59:59Z",
			start: "2026-11-30T00:00:00Z",
			end:   "2026-12-07T00:00:00Z",
		},
		{
			name:  "понедельник в полночь начинает неделю",
			kind:  PeriodWeekly,
			now:   "2026-12-07T00:00:00Z",
			start: "2026-12-07T00:00:00Z",
			end:   "2026-12-14T00:00:00Z",
		},
		{
			name:  "високосный февраль включает 29 число",
			kind:  PeriodMonthly,
			now:   "2028-02-29T23:59:59Z",
			start: "2028-02-01T00:00:00Z",
			end:   "2028-03-01T00:00:00Z",
		},
		{
			name:  "следующий месяц после декабря начинается в новом году",
			kind:  PeriodMonthly,
			now:   "2026-12-31T23:59:59Z",
			start: "2026-12-01T00:00:00Z",
			end:   "2027-01-01T00:00:00Z",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			now, err := time.Parse(time.RFC3339, tt.now)
			require.NoError(t, err)

			period, err := tt.kind.Bounds(now)
			require.NoError(t, err)

			assert.Equal(t, tt.start, period.Start().Format(time.RFC3339))
			assert.Equal(t, tt.end, period.End().Format(time.RFC3339))
			assert.Same(t, time.UTC, period.Start().Location())
			assert.Same(t, time.UTC, period.End().Location())
		})
	}

	t.Run("неизвестный вид периода", func(t *testing.T) {
		_, err := PeriodKind("yearly").Bounds(time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC))
		assert.ErrorIs(t, err, ErrInvalidPeriodKind)
	})
}

func TestNewRank(t *testing.T) {
	t.Run("1 — минимальное место", func(t *testing.T) {
		rank, err := NewRank(1)
		require.NoError(t, err)
		assert.Equal(t, 1, rank.Int())
	})

	t.Run("0 — ниже минимума", func(t *testing.T) {
		_, err := NewRank(0)
		assert.ErrorIs(t, err, ErrInvalidRank)
	})
}

func TestNewScore(t *testing.T) {
	t.Run("1 — минимальная сумма очков", func(t *testing.T) {
		score, err := NewScore(1)
		require.NoError(t, err)
		assert.Equal(t, 1, score.Int())
	})

	t.Run("0 — ниже минимума", func(t *testing.T) {
		_, err := NewScore(0)
		assert.ErrorIs(t, err, ErrInvalidScore)
	})
}
