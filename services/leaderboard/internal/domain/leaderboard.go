package domain

import (
	"slices"
	"time"
)

// Leaderboard — снимок рейтинга за календарный период.
type Leaderboard struct {
	period    Period
	updatedAt time.Time
	entries   []LeaderboardEntry
}

// NewLeaderboard создаёт снимок рейтинга за указанный период.
func NewLeaderboard(period Period, updatedAt time.Time, entries []LeaderboardEntry) Leaderboard {
	return Leaderboard{
		period:    period,
		updatedAt: updatedAt,
		entries:   slices.Clone(entries),
	}
}

// Геттеры.
func (l Leaderboard) Period() Period              { return l.period }
func (l Leaderboard) UpdatedAt() time.Time        { return l.updatedAt }
func (l Leaderboard) Entries() []LeaderboardEntry { return slices.Clone(l.entries) }
