package leaderboard

import (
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
		handler   func(ports.LeaderboardClientInterface) http.HandlerFunc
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
				tt.handler(mock).ServeHTTP(rr, req)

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
				tt.handler(mock).ServeHTTP(rr, req)

				assert.Equal(t, http.StatusServiceUnavailable, rr.Code)
				assert.Contains(t, rr.Body.String(), "leaderboard is temporarily unavailable")
			})
		})
	}
}
