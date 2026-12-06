package clients

import (
	"context"
	"errors"
	"fmt"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/habits"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
)

var _ ports.HabitsClientInterface = (*HabitsClient)(nil)

// HabitsClient — gRPC-клиент к Habits Service.
type HabitsClient struct {
	conn   *grpc.ClientConn
	client habits.HabitsServiceClient
}

// NewHabitsClient создаёт gRPC-клиент сервиса Habits
// через общий пакет pkg/grpc/client с настройками из bootstrap.
func NewHabitsClient(ctx context.Context, cfg grpcclient.Config) (*HabitsClient, error) {
	conn, err := grpcclient.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create habits grpc client: %w", err)
	}

	return &HabitsClient{
		conn:   conn,
		client: habits.NewHabitsServiceClient(conn),
	}, nil
}

// CreateHabit создаёт привычку.
func (c *HabitsClient) CreateHabit(ctx context.Context, req *habits.CreateHabitRequest) (*habits.Habit, error) {
	return c.client.CreateHabit(ctx, req)
}

// GetHabit возвращает привычку по id.
func (c *HabitsClient) GetHabit(ctx context.Context, id string) (*habits.Habit, error) {
	return c.client.GetHabit(ctx, &habits.GetHabitRequest{Id: id})
}

// GetHabits возвращает список привычек пользователя.
func (c *HabitsClient) GetHabits(ctx context.Context) (*habits.GetHabitsResponse, error) {
	return c.client.GetHabits(ctx, &habits.GetHabitsRequest{})
}

// PatchHabit применяет патч к привычке.
func (c *HabitsClient) PatchHabit(ctx context.Context, req *habits.PatchHabitRequest) (*habits.Habit, error) {
	return c.client.PatchHabit(ctx, req)
}

// DeleteHabit помечает привычку удалённой.
func (c *HabitsClient) DeleteHabit(ctx context.Context, id string) error {
	_, err := c.client.DeleteHabit(ctx, &habits.DeleteHabitRequest{Id: id})
	return err
}

// CompleteHabit отмечает выполнение привычки на дату.
func (c *HabitsClient) CompleteHabit(ctx context.Context, req *habits.CompleteHabitRequest) error {
	_, err := c.client.CompleteHabit(ctx, req)
	return err
}

// UncompleteHabit снимает отметку выполнения.
func (c *HabitsClient) UncompleteHabit(ctx context.Context, req *habits.UncompleteHabitRequest) error {
	_, err := c.client.UncompleteHabit(ctx, req)
	return err
}

// GetCompletions возвращает историю выполнений за период.
func (c *HabitsClient) GetCompletions(ctx context.Context, req *habits.GetCompletionsRequest) (*habits.GetCompletionsResponse, error) {
	return c.client.GetCompletions(ctx, req)
}

// IsHealthy проверяет состояние gRPC-соединения для /ready Gateway.
// Состояния Ready, Idle и Connecting проходят проверку.
func (c *HabitsClient) IsHealthy(ctx context.Context) error {
	if c.conn == nil {
		return errors.New("habits connection is nil")
	}

	state := c.conn.GetState()
	switch state {
	case connectivity.Ready, connectivity.Idle, connectivity.Connecting:
		return nil
	default:
		return fmt.Errorf("habits connection state: %s", state)
	}
}

// Close закрывает gRPC-соединение.
func (c *HabitsClient) Close() {
	if c.conn != nil {
		c.conn.Close()
	}
}
