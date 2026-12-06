package leaderboard

import leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"

// protoToLeaderboardResponse преобразует proto-рейтинг в HTTP-DTO.
func protoToLeaderboardResponse(p *leaderboardpb.GetLeaderboardResponse) LeaderboardResponse {
	resp := LeaderboardResponse{
		Entries: make([]LeaderboardEntry, 0, len(p.Entries)),
	}

	if p.PeriodStart != nil {
		resp.PeriodStart = p.PeriodStart.AsTime()
	}
	if p.PeriodEnd != nil {
		resp.PeriodEnd = p.PeriodEnd.AsTime()
	}
	if p.UpdatedAt != nil {
		resp.UpdatedAt = p.UpdatedAt.AsTime()
	}

	for _, entry := range p.Entries {
		resp.Entries = append(resp.Entries, LeaderboardEntry{
			Rank:   entry.Rank,
			UserID: entry.UserId,
			Score:  entry.Score,
		})
	}

	return resp
}
