package leaderboard

import (
	"context"

	leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
)

// mockLeaderboardClient — реализация порта клиента Leaderboard для тестов.
type mockLeaderboardClient struct {
	daily   *leaderboardpb.GetLeaderboardResponse
	weekly  *leaderboardpb.GetLeaderboardResponse
	monthly *leaderboardpb.GetLeaderboardResponse
	err     error
}

func (m *mockLeaderboardClient) GetDaily(_ context.Context) (*leaderboardpb.GetLeaderboardResponse, error) {
	return m.daily, m.err
}

func (m *mockLeaderboardClient) GetWeekly(_ context.Context) (*leaderboardpb.GetLeaderboardResponse, error) {
	return m.weekly, m.err
}

func (m *mockLeaderboardClient) GetMonthly(_ context.Context) (*leaderboardpb.GetLeaderboardResponse, error) {
	return m.monthly, m.err
}

func (m *mockLeaderboardClient) Close() {}
