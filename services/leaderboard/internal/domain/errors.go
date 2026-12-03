package domain

import "errors"

// Leaderboard — ошибки чтения готового рейтинга.
var (
	ErrLeaderboardUnavailable = errors.New("leaderboard is temporarily unavailable")
)

// Value objects — ошибки валидации VO
var (
	ErrInvalidRank       = errors.New("invalid rank")
	ErrInvalidScore      = errors.New("invalid score")
	ErrInvalidPeriodKind = errors.New("invalid period kind")
)
