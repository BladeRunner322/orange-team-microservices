package clients

import (
	"context"
	"errors"
	"fmt"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
)

var _ ports.LeaderboardClientInterface = (*LeaderboardClient)(nil)

// LeaderboardClient — gRPC-клиент к сервису Leaderboard.
type LeaderboardClient struct {
	conn   *grpc.ClientConn
	client leaderboard.LeaderboardServiceClient
}

// NewLeaderboardClient создаёт gRPC-клиент сервиса Leaderboard
// через общий пакет pkg/grpc/client с настройками из bootstrap.
func NewLeaderboardClient(ctx context.Context, cfg grpcclient.Config) (*LeaderboardClient, error) {
	conn, err := grpcclient.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create leaderboard grpc client: %w", err)
	}

	return &LeaderboardClient{
		conn:   conn,
		client: leaderboard.NewLeaderboardServiceClient(conn),
	}, nil
}

// GetDaily возвращает дневной рейтинг.
func (c *LeaderboardClient) GetDaily(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error) {
	return c.client.GetDaily(ctx, &leaderboard.GetDailyRequest{})
}

// GetWeekly возвращает недельный рейтинг.
func (c *LeaderboardClient) GetWeekly(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error) {
	return c.client.GetWeekly(ctx, &leaderboard.GetWeeklyRequest{})
}

// GetMonthly возвращает месячный рейтинг.
func (c *LeaderboardClient) GetMonthly(ctx context.Context) (*leaderboard.GetLeaderboardResponse, error) {
	return c.client.GetMonthly(ctx, &leaderboard.GetMonthlyRequest{})
}

// IsHealthy проверяет состояние gRPC-соединения для /ready Gateway.
// Состояния Ready, Idle и Connecting проходят проверку.
func (c *LeaderboardClient) IsHealthy(ctx context.Context) error {
	if c.conn == nil {
		return errors.New("leaderboard connection is nil")
	}

	state := c.conn.GetState()
	switch state {
	case connectivity.Ready, connectivity.Idle, connectivity.Connecting:
		return nil
	default:
		return fmt.Errorf("leaderboard connection state: %s", state)
	}
}

// Close закрывает gRPC-соединение.
func (c *LeaderboardClient) Close() {
	if c.conn != nil {
		c.conn.Close()
	}
}
