package domain

import (
	"github.com/google/uuid"
)

// LeaderboardEntry — строка рейтинга с местом пользователя и суммой очков.
type LeaderboardEntry struct {
	rank   Rank
	userID uuid.UUID
	score  Score
}

// NewLeaderboardEntry создаёт строку рейтинга из доменных значений.
func NewLeaderboardEntry(rank Rank, userID uuid.UUID, score Score) LeaderboardEntry {
	return LeaderboardEntry{
		rank:   rank,
		userID: userID,
		score:  score,
	}
}

// Геттеры.
func (e LeaderboardEntry) Rank() Rank        { return e.rank }
func (e LeaderboardEntry) UserID() uuid.UUID { return e.userID }
func (e LeaderboardEntry) Score() Score      { return e.score }
