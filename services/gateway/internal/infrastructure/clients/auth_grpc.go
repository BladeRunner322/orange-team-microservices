package clients

import (
	"context"
	"errors"
	"fmt"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/auth"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
)

var _ ports.AuthClientInterface = (*AuthClient)(nil)

type AuthClient struct {
	conn   *grpc.ClientConn
	client auth.AuthServiceClient
}

// NewAuthClient создаёт gRPC-клиент сервиса Auth
// через общий пакет pkg/grpc/client с настройками из bootstrap.
func NewAuthClient(ctx context.Context, cfg grpcclient.Config) (*AuthClient, error) {
	conn, err := grpcclient.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create auth grpc client: %w", err)
	}

	return &AuthClient{
		conn:   conn,
		client: auth.NewAuthServiceClient(conn),
	}, nil
}

func (c *AuthClient) ValidateToken(ctx context.Context, token string) (ports.UserInfo, error) {
	resp, err := c.client.ValidateToken(ctx, &auth.ValidateTokenRequest{Token: token})
	if err != nil {
		return ports.UserInfo{}, err
	}
	if !resp.Valid {
		return ports.UserInfo{}, nil
	}
	return ports.UserInfo{
		UserID: resp.UserId,
		Role:   resp.Role,
	}, nil
}

func (c *AuthClient) Register(ctx context.Context, email, password, fullName string) (*auth.RegisterResponse, error) {
	req := &auth.RegisterRequest{
		Email:    email,
		Password: password,
		FullName: fullName,
	}
	return c.client.Register(ctx, req)
}

func (c *AuthClient) Login(ctx context.Context, email, password string) (*auth.LoginResponse, error) {
	req := &auth.LoginRequest{
		Email:    email,
		Password: password,
	}
	return c.client.Login(ctx, req)
}

func (c *AuthClient) RefreshToken(ctx context.Context, refreshToken string) (*auth.RefreshTokenResponse, error) {
	req := &auth.RefreshTokenRequest{
		RefreshToken: refreshToken,
	}
	return c.client.RefreshToken(ctx, req)
}

func (c *AuthClient) Logout(ctx context.Context, refreshToken string) error {
	req := &auth.LogoutRequest{
		RefreshToken: refreshToken,
	}
	_, err := c.client.Logout(ctx, req)
	return err
}

func (c *AuthClient) GetAccountName(ctx context.Context, userID string) (string, error) {
	resp, err := c.client.GetAccountName(ctx, &auth.GetAccountNameRequest{UserId: userID})
	if err != nil {
		return "", err
	}
	return resp.GetFullName(), nil
}

func (c *AuthClient) GetAccountNames(ctx context.Context, userIDs []string) (map[string]string, error) {
	resp, err := c.client.GetAccountNames(ctx, &auth.GetAccountNamesRequest{UserIds: userIDs})
	if err != nil {
		return nil, err
	}

	accounts := resp.GetAccounts()
	names := make(map[string]string, len(accounts))
	for _, account := range accounts {
		names[account.GetUserId()] = account.GetFullName()
	}
	return names, nil
}

// IsHealthy проверяет состояние gRPC-соединения для /ready Gateway.
// Состояния Ready, Idle и Connecting проходят проверку.
func (c *AuthClient) IsHealthy(ctx context.Context) error {
	if c.conn == nil {
		return errors.New("auth connection is nil")
	}

	state := c.conn.GetState()
	switch state {
	case connectivity.Ready, connectivity.Idle, connectivity.Connecting:
		return nil
	default:
		return fmt.Errorf("auth connection state: %s", state)
	}
}

func (c *AuthClient) Close() {
	if c.conn != nil {
		c.conn.Close()
	}
}
