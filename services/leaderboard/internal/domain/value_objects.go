package domain

import (
	"time"
)

// PeriodKind задаёт вид календарного периода.
type PeriodKind string

const (
	PeriodDaily   PeriodKind = "daily"
	PeriodWeekly  PeriodKind = "weekly"
	PeriodMonthly PeriodKind = "monthly"
)

// Period — интервал в UTC с включённым началом и исключённым концом.
type Period struct {
	start time.Time
	end   time.Time
}

// Bounds определяет границы периода, в который попадает now.
func (kind PeriodKind) Bounds(now time.Time) (Period, error) {
	year, month, day := now.UTC().Date()
	dayStart := time.Date(year, month, day, 0, 0, 0, 0, time.UTC)

	switch kind {
	case PeriodDaily:
		return Period{
			start: dayStart,
			end:   dayStart.AddDate(0, 0, 1),
		}, nil

	case PeriodWeekly:
		// Weekday считает от воскресенья. Для начала недели считаем от понедельника.
		daysSinceMonday := (int(dayStart.Weekday()) + 6) % 7
		start := dayStart.AddDate(0, 0, -daysSinceMonday)

		return Period{
			start: start,
			end:   start.AddDate(0, 0, 7),
		}, nil

	case PeriodMonthly:
		start := time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)

		return Period{
			start: start,
			end:   start.AddDate(0, 1, 0),
		}, nil

	default:
		return Period{}, ErrInvalidPeriodKind
	}
}

func (p Period) Start() time.Time { return p.start }
func (p Period) End() time.Time   { return p.end }

// Rank — место участника в рейтинге, начиная с единицы.
type Rank int

func NewRank(raw int) (Rank, error) {
	if raw < 1 {
		return 0, ErrInvalidRank
	}

	return Rank(raw), nil
}

func (r Rank) Int() int { return int(r) }

// Score — положительная сумма очков участника за период.
type Score int

func NewScore(raw int) (Score, error) {
	if raw < 1 {
		return 0, ErrInvalidScore
	}

	return Score(raw), nil
}

func (s Score) Int() int { return int(s) }
