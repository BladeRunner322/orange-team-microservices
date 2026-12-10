package usecases

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/domain"
)

func TestGetAccountName_Execute(t *testing.T) {
	log := logger.NewTestLogger()
	ctx := context.Background()

	t.Run("возвращает имя аккаунта по ID", func(t *testing.T) {
		repo := newMockRepository()
		user := domain.NewUser("test@example.com", "test-password-hash", "Test User")
		otherUser := domain.NewUser("other@example.com", "test-password-hash", "Other User")
		require.NoError(t, repo.Save(ctx, user))
		require.NoError(t, repo.Save(ctx, otherUser))

		fullName, err := NewGetAccountName(repo, log).Execute(ctx, user.ID())

		require.NoError(t, err)
		assert.Equal(t, "Test User", fullName)
	})

	t.Run("аккаунт не найден", func(t *testing.T) {
		fullName, err := NewGetAccountName(newMockRepository(), log).Execute(ctx, uuid.New())

		require.ErrorIs(t, err, domain.ErrUserNotFound)
		assert.Empty(t, fullName)
	})

	t.Run("ошибка репозитория", func(t *testing.T) {
		repo := newMockRepository()
		repo.err = errors.New("database unavailable")

		fullName, err := NewGetAccountName(repo, log).Execute(ctx, uuid.New())

		require.ErrorIs(t, err, repo.err)
		assert.Empty(t, fullName)
	})
}
