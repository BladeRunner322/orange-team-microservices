package leaderboardgrpc

import (
	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

// protoLeaderboardEntriesFromDomain преобразует строки рейтинга в protobuf.
func protoLeaderboardEntriesFromDomain(entries []domain.LeaderboardEntry) []*leaderboard.LeaderboardEntry {
	result := make([]*leaderboard.LeaderboardEntry, 0, len(entries))
	for _, entry := range entries {
		result = append(result, &leaderboard.LeaderboardEntry{
			Rank:   int32(entry.Rank().Int()),
			UserId: entry.UserID().String(),
			Score:  int64(entry.Score().Int()),
		})
	}
	return result
}
