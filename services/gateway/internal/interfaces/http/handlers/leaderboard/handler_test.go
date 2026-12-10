package leaderboard

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	leaderboardpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/timestamppb"
)

func TestLeaderboardHandlers(t *testing.T) {
	periodStart := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	mock := &mockLeaderboardClient{
		daily:   &leaderboardpb.GetLeaderboardResponse{PeriodEnd: timestamppb.New(periodStart.AddDate(0, 0, 1))},
		weekly:  &leaderboardpb.GetLeaderboardResponse{PeriodEnd: timestamppb.New(periodStart.AddDate(0, 0, 7))},
		monthly: &leaderboardpb.GetLeaderboardResponse{PeriodEnd: timestamppb.New(periodStart.AddDate(0, 1, 0))},
	}

	tests := []struct {
		path      string
		handler   func(ports.LeaderboardClientInterface, accountNamesClient, time.Duration) http.HandlerFunc
		periodEnd time.Time
	}{
		{"/leaderboard/daily", GetDailyHandler, periodStart.AddDate(0, 0, 1)},
		{"/leaderboard/weekly", GetWeeklyHandler, periodStart.AddDate(0, 0, 7)},
		{"/leaderboard/monthly", GetMonthlyHandler, periodStart.AddDate(0, 1, 0)},
	}

	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tt.path, nil)

			t.Run("готовый пустой рейтинг", func(t *testing.T) {
				rr := httptest.NewRecorder()
				tt.handler(mock, nil, time.Second).ServeHTTP(rr, req)

				require.Equal(t, http.StatusOK, rr.Code)
				var resp LeaderboardResponse
				require.NoError(t, json.Unmarshal(rr.Body.Bytes(), &resp))
				assert.Equal(t, tt.periodEnd, resp.PeriodEnd)
				assert.NotNil(t, resp.Entries)
				assert.Empty(t, resp.Entries)
			})

			t.Run("рейтинг недоступен", func(t *testing.T) {
				rr := httptest.NewRecorder()
				mock := &mockLeaderboardClient{
					err: status.Error(codes.Unavailable, "leaderboard is temporarily unavailable"),
				}
				tt.handler(mock, nil, time.Second).ServeHTTP(rr, req)

				assert.Equal(t, http.StatusServiceUnavailable, rr.Code)
				assert.Contains(t, rr.Body.String(), "leaderboard is temporarily unavailable")
			})
		})
	}
}

func TestDailyLeaderboardAccountNames(t *testing.T) {
	const firstID = "9ab37424-ce64-4904-a5fb-7c63fb166c4e"
	const secondID = "cc2f6d20-ed7e-4154-8e24-82b822fde7c1"

	leaderboardClient := &mockLeaderboardClient{
		daily: &leaderboardpb.GetLeaderboardResponse{
			Entries: []*leaderboardpb.LeaderboardEntry{
				{Rank: 1, UserId: firstID, Score: 1011},
				{Rank: 2, UserId: secondID, Score: 698},
			},
		},
	}

	tests := []struct {
		name        string
		names       map[string]string
		authErr     error
		wantEntries []LeaderboardEntry
	}{
		{
			name:  "имена добавляются по UUID",
			names: map[string]string{secondID: "Иван Петров", firstID: "Мария Иванова"},
			wantEntries: []LeaderboardEntry{
				{Rank: 1, UserID: firstID, FullName: "Мария Иванова", Score: 1011},
				{Rank: 2, UserID: secondID, FullName: "Иван Петров", Score: 698},
			},
		},
		{
			name:    "рейтинг доступен при сбое Auth",
			authErr: status.Error(codes.Unavailable, "auth is temporarily unavailable"),
			wantEntries: []LeaderboardEntry{
				{Rank: 1, UserID: firstID, Score: 1011},
				{Rank: 2, UserID: secondID, Score: 698},
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			authClient := &mockAccountNamesClient{names: tt.names, err: tt.authErr}
			req := httptest.NewRequest(http.MethodGet, "/leaderboard/daily", nil)
			rr := httptest.NewRecorder()

			GetDailyHandler(leaderboardClient, authClient, time.Second).ServeHTTP(rr, req)

			require.Equal(t, http.StatusOK, rr.Code)
			assert.Equal(t, [][]string{{firstID, secondID}}, authClient.calls)

			var resp LeaderboardResponse
			require.NoError(t, json.Unmarshal(rr.Body.Bytes(), &resp))
			assert.Equal(t, tt.wantEntries, resp.Entries)
			if tt.authErr != nil {
				assert.NotContains(t, rr.Body.String(), `"full_name"`)
			}
		})
	}

	t.Run("рейтинг доступен при таймауте запроса имён", func(t *testing.T) {
		authClient := &mockAccountNamesClient{waitForTimeout: true}
		ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
		defer cancel()

		req := httptest.NewRequestWithContext(ctx, http.MethodGet, "/leaderboard/daily", nil)
		rr := httptest.NewRecorder()

		GetDailyHandler(leaderboardClient, authClient, 10*time.Millisecond).ServeHTTP(rr, req)

		require.NoError(t, ctx.Err())
		require.Equal(t, http.StatusOK, rr.Code)
		assert.Equal(t, [][]string{{firstID, secondID}}, authClient.calls)
		assert.NotContains(t, rr.Body.String(), `"full_name"`)

		var resp LeaderboardResponse
		require.NoError(t, json.Unmarshal(rr.Body.Bytes(), &resp))
		assert.Equal(t, []LeaderboardEntry{
			{Rank: 1, UserID: firstID, Score: 1011},
			{Rank: 2, UserID: secondID, Score: 698},
		}, resp.Entries)
	})
}
