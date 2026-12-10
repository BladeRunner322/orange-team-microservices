package usecases

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/domain"
)

func TestGetAccountNames_Execute(t *testing.T) {
	log := logger.NewTestLogger()
	ctx := context.Background()

	t.Run("возвращает имена найденных аккаунтов", func(t *testing.T) {
		repo := newMockRepository()
		first := domain.NewUser("first@example.com", "test-password-hash", "First User")
		second := domain.NewUser("second@example.com", "test-password-hash", "Second User")
		unrequested := domain.NewUser("other@example.com", "test-password-hash", "Other User")
		require.NoError(t, repo.Save(ctx, first))
		require.NoError(t, repo.Save(ctx, second))
		require.NoError(t, repo.Save(ctx, unrequested))

		ids := []uuid.UUID{first.ID(), uuid.New(), second.ID()}
		accounts, err := NewGetAccountNames(repo, log).Execute(ctx, ids)

		require.NoError(t, err)
		assert.ElementsMatch(t, []ports.AccountName{
			{UserID: first.ID(), FullName: "First User"},
			{UserID: second.ID(), FullName: "Second User"},
		}, accounts)
	})

	t.Run("ошибка репозитория", func(t *testing.T) {
		repo := newMockRepository()
		repo.err = errors.New("database unavailable")

		accounts, err := NewGetAccountNames(repo, log).Execute(ctx, []uuid.UUID{uuid.New()})

		require.ErrorIs(t, err, repo.err)
		assert.Nil(t, accounts)
	})
}
