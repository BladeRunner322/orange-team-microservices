package leaderboard

import (
	"testing"
	"time"

	leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/stretchr/testify/assert"
	"google.golang.org/protobuf/types/known/timestamppb"
)

func TestProtoToLeaderboardResponse(t *testing.T) {
	t.Run("рейтинг с участниками", func(t *testing.T) {
		start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
		end := start.AddDate(0, 0, 1)
		updatedAt := start.Add(time.Minute)

		resp := protoToLeaderboardResponse(&leaderboardpb.GetLeaderboardResponse{
			PeriodStart: timestamppb.New(start),
			PeriodEnd:   timestamppb.New(end),
			UpdatedAt:   timestamppb.New(updatedAt),
			Entries: []*leaderboardpb.LeaderboardEntry{
				{Rank: 1, UserId: "user-1", Score: 3_000_000_000},
				{Rank: 2, UserId: "user-2", Score: 120},
			},
		})

		assert.Equal(t, LeaderboardResponse{
			PeriodStart: start,
			PeriodEnd:   end,
			UpdatedAt:   updatedAt,
			Entries: []LeaderboardEntry{
				{Rank: 1, UserID: "user-1", Score: 3_000_000_000},
				{Rank: 2, UserID: "user-2", Score: 120},
			},
		}, resp)
	})

	t.Run("пустой рейтинг", func(t *testing.T) {
		resp := protoToLeaderboardResponse(&leaderboardpb.GetLeaderboardResponse{})

		assert.Equal(t, LeaderboardResponse{Entries: []LeaderboardEntry{}}, resp)
	})
}
