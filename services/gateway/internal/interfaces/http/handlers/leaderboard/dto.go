package leaderboard

import "time"

// LeaderboardResponse — HTTP-представление рейтинга за период.
type LeaderboardResponse struct {
	PeriodStart time.Time          `json:"period_start" format:"date-time" validate:"required"`
	PeriodEnd   time.Time          `json:"period_end" format:"date-time" validate:"required"`
	UpdatedAt   time.Time          `json:"updated_at" format:"date-time" validate:"required"`
	Entries     []LeaderboardEntry `json:"entries" validate:"required"`
}

// LeaderboardEntry — строка рейтинга с местом, пользователем и очками.
type LeaderboardEntry struct {
	Rank     int32  `json:"rank" validate:"required"`
	UserID   string `json:"user_id" validate:"required"`
	FullName string `json:"full_name,omitempty"`
	Score    int64  `json:"score" validate:"required"`
}
