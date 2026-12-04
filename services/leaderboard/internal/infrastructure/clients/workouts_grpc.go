package clients

import (
	"context"
	"errors"
	"fmt"
	"math"

	"github.com/google/uuid"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/workouts"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"
	"google.golang.org/protobuf/types/known/timestamppb"
)

var _ ports.WorkoutsClient = (*WorkoutsClient)(nil)

// WorkoutsClient — gRPC-клиент к Workouts Service.
type WorkoutsClient struct {
	conn   *grpc.ClientConn
	client workouts.WorkoutsServiceClient
}

// NewWorkoutsClient создаёт gRPC-клиент к сервису Workouts.
func NewWorkoutsClient(ctx context.Context, cfg grpcclient.Config) (*WorkoutsClient, error) {
	conn, err := grpcclient.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create workouts grpc client: %w", err)
	}

	return &WorkoutsClient{
		conn:   conn,
		client: workouts.NewWorkoutsServiceClient(conn),
	}, nil
}

// GetTop запрашивает первые строки рейтинга за заданный период.
func (c *WorkoutsClient) GetTop(ctx context.Context, period domain.Period, limit int) ([]ports.UserScore, error) {
	if limit <= 0 || limit > math.MaxInt32 {
		return nil, fmt.Errorf("invalid top scores limit: %d", limit)
	}

	resp, err := c.client.GetTopScores(ctx, &workouts.GetTopScoresRequest{
		Start: timestamppb.New(period.Start()),
		End:   timestamppb.New(period.End()),
		Limit: int32(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("get top scores from workouts: %w", err)
	}

	scores := make([]ports.UserScore, 0, len(resp.GetScores()))
	for _, row := range resp.GetScores() {
		userID, err := uuid.Parse(row.GetUserId())
		if err != nil {
			return nil, fmt.Errorf("parse user ID from workouts response: %w", err)
		}

		rawScore := row.GetScore()
		score := int(rawScore)
		if int64(score) != rawScore {
			return nil, fmt.Errorf("workouts score does not fit in int: %d", rawScore)
		}

		scores = append(scores, ports.UserScore{
			UserID: userID,
			Score:  score,
		})
	}

	return scores, nil
}

// IsHealthy проверяет состояние gRPC-соединения с Workouts.
func (c *WorkoutsClient) IsHealthy(ctx context.Context) error {
	if c.conn == nil {
		return errors.New("workouts connection is nil")
	}

	state := c.conn.GetState()
	switch state {
	case connectivity.Ready, connectivity.Idle, connectivity.Connecting:
		return nil
	default:
		return fmt.Errorf("workouts connection state: %s", state)
	}
}

// Close закрывает gRPC-соединение.
func (c *WorkoutsClient) Close() {
	if c.conn != nil {
		c.conn.Close()
	}
}
