// Package authgrpc реализует gRPC-сервер Auth-сервиса: обработчики RPC и мапперы proto ↔ domain.
package authgrpc

import (
	"context"
	"errors"

	"github.com/google/uuid"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/auth"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/application/usecases"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/domain"
)

var _ auth.AuthServiceServer = (*Server)(nil)

type Server struct {
	auth.UnimplementedAuthServiceServer
	registerUC        *usecases.Register
	loginUC           *usecases.Login
	validateTokenUC   *usecases.Validate
	refreshTokenUC    *usecases.RefreshToken
	logoutUC          *usecases.Logout
	getAccountNameUC  *usecases.GetAccountName
	getAccountNamesUC *usecases.GetAccountNames
}

func NewServer(
	registerUC *usecases.Register,
	loginUC *usecases.Login,
	validateTokenUC *usecases.Validate,
	refreshTokenUC *usecases.RefreshToken,
	logoutUC *usecases.Logout,
	getAccountNameUC *usecases.GetAccountName,
	getAccountNamesUC *usecases.GetAccountNames,
) *Server {
	return &Server{
		registerUC:        registerUC,
		loginUC:           loginUC,
		validateTokenUC:   validateTokenUC,
		refreshTokenUC:    refreshTokenUC,
		logoutUC:          logoutUC,
		getAccountNameUC:  getAccountNameUC,
		getAccountNamesUC: getAccountNamesUC,
	}
}

func (s *Server) Register(
	ctx context.Context,
	req *auth.RegisterRequest,
) (*auth.RegisterResponse, error) {
	email, password, fullName := registerParamsFromProto(req)
	user, err := s.registerUC.Execute(ctx, email, password, fullName)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmailAlreadyExists):
			return nil, status.Error(codes.AlreadyExists, "email already exists")
		case errors.Is(err, domain.ErrInvalidEmail):
			return nil, status.Error(codes.InvalidArgument, "invalid email")
		case errors.Is(err, domain.ErrInvalidFullName):
			return nil, status.Error(codes.InvalidArgument, "invalid full name")
		case errors.Is(err, domain.ErrWeakPassword):
			return nil, status.Error(codes.InvalidArgument, "password must be at least 8 characters long")
		default:
			return nil, status.Error(codes.Internal, "internal server error")
		}
	}
	return protoRegisterResponseFromDomain(user), nil
}

func (s *Server) Login(
	ctx context.Context,
	req *auth.LoginRequest,
) (*auth.LoginResponse, error) {
	email, password := loginParamsFromProto(req)
	result, err := s.loginUC.Execute(ctx, email, password)
	if err != nil {
		if errors.Is(err, domain.ErrInvalidCredentials) {
			return nil, status.Error(codes.Unauthenticated, "invalid credentials")
		}
		return nil, status.Error(codes.Internal, "internal server error")
	}

	return protoLoginResponseFromTokens(result.AccessToken, result.RefreshToken), nil
}

func (s *Server) ValidateToken(
	ctx context.Context,
	req *auth.ValidateTokenRequest,
) (*auth.ValidateTokenResponse, error) {
	token := tokenFromProto(req)
	info, err := s.validateTokenUC.Execute(ctx, token)
	if err != nil {
		return &auth.ValidateTokenResponse{Valid: false}, nil
	}
	return protoValidateTokenResponseFromUserInfo(info, true), nil
}

func (s *Server) RefreshToken(
	ctx context.Context,
	req *auth.RefreshTokenRequest,
) (*auth.RefreshTokenResponse, error) {
	result, err := s.refreshTokenUC.Execute(ctx, req.RefreshToken)
	if err != nil {
		if errors.Is(err, domain.ErrInvalidRefreshToken) {
			return nil, status.Error(codes.Unauthenticated, "invalid refresh token")
		}
		return nil, status.Error(codes.Internal, "internal server error")
	}
	return protoRefreshTokenResponseFromTokens(result.AccessToken, result.RefreshToken), nil
}

func (s *Server) Logout(
	ctx context.Context,
	req *auth.LogoutRequest,
) (*auth.LogoutResponse, error) {
	err := s.logoutUC.Execute(ctx, req.RefreshToken)
	if err != nil {
		if errors.Is(err, domain.ErrInvalidRefreshToken) {
			return nil, status.Error(codes.InvalidArgument, "invalid refresh token")
		}
		return nil, status.Error(codes.Internal, "internal server error")
	}
	return &auth.LogoutResponse{}, nil
}

func (s *Server) GetAccountName(
	ctx context.Context,
	req *auth.GetAccountNameRequest,
) (*auth.GetAccountNameResponse, error) {
	userID, err := uuid.Parse(req.GetUserId())
	if err != nil || userID == uuid.Nil {
		return nil, status.Error(codes.InvalidArgument, "invalid user id")
	}

	fullName, err := s.getAccountNameUC.Execute(ctx, userID)
	if errors.Is(err, domain.ErrUserNotFound) {
		return nil, status.Error(codes.NotFound, "user not found")
	}
	if err != nil {
		return nil, status.Error(codes.Internal, "internal server error")
	}

	return &auth.GetAccountNameResponse{FullName: fullName}, nil
}

func (s *Server) GetAccountNames(
	ctx context.Context,
	req *auth.GetAccountNamesRequest,
) (*auth.GetAccountNamesResponse, error) {
	rawIDs := req.GetUserIds()
	userIDs := make([]uuid.UUID, 0, len(rawIDs))
	for _, rawID := range rawIDs {
		userID, err := uuid.Parse(rawID)
		if err != nil || userID == uuid.Nil {
			return nil, status.Error(codes.InvalidArgument, "invalid user id")
		}
		userIDs = append(userIDs, userID)
	}

	accounts, err := s.getAccountNamesUC.Execute(ctx, userIDs)
	if err != nil {
		return nil, status.Error(codes.Internal, "internal server error")
	}

	resp := protoGetAccountNamesResponseFromAccounts(accounts)
	return resp, nil
}
