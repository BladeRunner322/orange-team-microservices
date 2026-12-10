package usecases

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/domain"
)

type GetAccountName struct {
	repo   ports.Repository
	logger *logger.Logger
}

func NewGetAccountName(repo ports.Repository, log *logger.Logger) *GetAccountName {
	return &GetAccountName{
		repo:   repo,
		logger: log,
	}
}

func (uc *GetAccountName) Execute(ctx context.Context, userID uuid.UUID) (string, error) {
	log := uc.logger.With("operation", "GetAccountName")

	user, err := uc.repo.FindByID(ctx, userID)
	if errors.Is(err, domain.ErrUserNotFound) {
		log.Warn("user not found")
		return "", err
	}
	if err != nil {
		log.Error("failed to find user by id", "error", err)
		return "", fmt.Errorf("find user by id: %w", err)
	}

	accountName := user.FullName().String()

	return accountName, nil
}
