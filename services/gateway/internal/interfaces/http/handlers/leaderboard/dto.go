package leaderboard

import "time"

// LeaderboardResponse — HTTP-представление рейтинга за период.
type LeaderboardResponse struct {
	PeriodStart time.Time          `json:"period_start"`
	PeriodEnd   time.Time          `json:"period_end"`
	UpdatedAt   time.Time          `json:"updated_at"`
	Entries     []LeaderboardEntry `json:"entries"`
}

// LeaderboardEntry — строка рейтинга с местом, пользователем и очками.
type LeaderboardEntry struct {
	Rank     int32  `json:"rank"`
	UserID   string `json:"user_id"`
	FullName string `json:"full_name,omitempty"`
	Score    int64  `json:"score"`
}
