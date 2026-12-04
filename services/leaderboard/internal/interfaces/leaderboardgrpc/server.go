// Package leaderboardgrpc реализует gRPC-сервер Leaderboard.
package leaderboardgrpc

import (
	"context"
	"errors"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/usecases"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/timestamppb"
)

var _ leaderboard.LeaderboardServiceServer = (*Server)(nil)

type Server struct {
	leaderboard.UnimplementedLeaderboardServiceServer

	getLeaderboardUC *usecases.GetLeaderboard
}

func NewServer(getLeaderboardUC *usecases.GetLeaderboard) *Server {
	return &Server{getLeaderboardUC: getLeaderboardUC}
}

// GetDaily возвращает дневной топ.
func (s *Server) GetDaily(ctx context.Context, _ *leaderboard.GetDailyRequest) (*leaderboard.GetLeaderboardResponse, error) {
	return s.getLeaderboard(ctx, domain.PeriodDaily)
}

// GetWeekly возвращает недельный топ.
func (s *Server) GetWeekly(ctx context.Context, _ *leaderboard.GetWeeklyRequest) (*leaderboard.GetLeaderboardResponse, error) {
	return s.getLeaderboard(ctx, domain.PeriodWeekly)
}

// GetMonthly возвращает месячный топ.
func (s *Server) GetMonthly(ctx context.Context, _ *leaderboard.GetMonthlyRequest) (*leaderboard.GetLeaderboardResponse, error) {
	return s.getLeaderboard(ctx, domain.PeriodMonthly)
}

// getLeaderboard читает готовый топ и собирает protobuf-ответ.
func (s *Server) getLeaderboard(ctx context.Context, kind domain.PeriodKind) (*leaderboard.GetLeaderboardResponse, error) {
	top, err := s.getLeaderboardUC.Execute(ctx, kind)
	if err != nil {
		return nil, mapError(err)
	}

	period := top.Period()
	resp := &leaderboard.GetLeaderboardResponse{
		PeriodStart: timestamppb.New(period.Start()),
		PeriodEnd:   timestamppb.New(period.End()),
		UpdatedAt:   timestamppb.New(top.UpdatedAt()),
		Entries:     protoLeaderboardEntriesFromDomain(top.Entries()),
	}

	return resp, nil
}

// mapError преобразует ошибки сценария в gRPC-статусы.
func mapError(err error) error {
	switch {
	case errors.Is(err, domain.ErrLeaderboardUnavailable):
		return status.Error(codes.Unavailable, "leaderboard is temporarily unavailable")
	default:
		return status.Error(codes.Internal, "internal server error")
	}
}
