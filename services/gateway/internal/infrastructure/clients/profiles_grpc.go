package clients

import (
	"context"
	"errors"
	"fmt"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/profiles"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"
)

var _ ports.ProfilesClientInterface = (*ProfilesClient)(nil)

// ProfilesClient — gRPC-клиент к Profiles Service.
type ProfilesClient struct {
	conn   *grpc.ClientConn
	client profiles.ProfilesServiceClient
}

// NewProfilesClient создаёт gRPC-клиент сервиса Profiles
// через общий пакет pkg/grpc/client с настройками из bootstrap.
func NewProfilesClient(ctx context.Context, cfg grpcclient.Config) (*ProfilesClient, error) {
	conn, err := grpcclient.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create profiles grpc client: %w", err)
	}

	return &ProfilesClient{
		conn:   conn,
		client: profiles.NewProfilesServiceClient(conn),
	}, nil
}

// GetMyProfile возвращает профиль текущего пользователя.
func (c *ProfilesClient) GetMyProfile(ctx context.Context) (*profiles.UserProfile, error) {
	req := &profiles.GetMyProfileRequest{}
	return c.client.GetMyProfile(ctx, req)
}

// PatchMyProfile применяет патч к профилю текущего пользователя.
func (c *ProfilesClient) PatchMyProfile(ctx context.Context, req *profiles.PatchMyProfileRequest) (*profiles.UserProfile, error) {
	return c.client.PatchMyProfile(ctx, req)
}

// DeleteMyProfile удаляет профиль текущего пользователя.
func (c *ProfilesClient) DeleteMyProfile(ctx context.Context) error {
	req := &profiles.DeleteMyProfileRequest{}
	_, err := c.client.DeleteMyProfile(ctx, req)

	return err
}

// IsHealthy проверяет состояние gRPC-соединения для /ready Gateway.
// Состояния Ready, Idle и Connecting проходят проверку.
func (c *ProfilesClient) IsHealthy(ctx context.Context) error {
	if c.conn == nil {
		return errors.New("profiles connection is nil")
	}

	state := c.conn.GetState()
	switch state {
	case connectivity.Ready, connectivity.Idle, connectivity.Connecting:
		return nil
	default:
		return fmt.Errorf("profiles connection state: %s", state)
	}
}

// Close закрывает gRPC-соединение.
func (c *ProfilesClient) Close() {
	if c.conn != nil {
		c.conn.Close()
	}
}
