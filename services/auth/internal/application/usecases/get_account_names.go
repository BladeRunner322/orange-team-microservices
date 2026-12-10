package usecases

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/application/ports"
)

type GetAccountNames struct {
	repo   ports.Repository
	logger *logger.Logger
}

func NewGetAccountNames(repo ports.Repository, log *logger.Logger) *GetAccountNames {
	return &GetAccountNames{
		repo:   repo,
		logger: log,
	}
}

func (uc *GetAccountNames) Execute(ctx context.Context, userIDs []uuid.UUID) ([]ports.AccountName, error) {
	log := uc.logger.With("operation", "GetAccountNames")

	accounts, err := uc.repo.FindAccountNames(ctx, userIDs)
	if err != nil {
		log.Error("failed to find account names", "error", err)
		return nil, fmt.Errorf("find account names: %w", err)
	}

	return accounts, nil
}
