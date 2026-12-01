package domain

import (
	"github.com/google/uuid"
)

// Entry — строка рейтинга с местом пользователя и суммой очков.
type Entry struct {
	rank   Rank
	userID uuid.UUID
	score  Score
}

// NewEntry создаёт строку рейтинга из доменных значений.
func NewEntry(rank Rank, userID uuid.UUID, score Score) Entry {
	return Entry{
		rank:   rank,
		userID: userID,
		score:  score,
	}
}

// Геттеры.
func (e Entry) Rank() Rank        { return e.rank }
func (e Entry) UserID() uuid.UUID { return e.userID }
func (e Entry) Score() Score      { return e.score }
