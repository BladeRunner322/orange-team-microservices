package usecases

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/auth/internal/domain"
	"github.com/google/uuid"
)

// mockRepository реализует ports.Repository
type mockRepository struct {
	users   map[string]domain.User // key = email
	err     error                  // общая — все методы возвращают её
	saveErr error                  // только Save — проверяется раньше общей err
}

func newMockRepository() *mockRepository {
	return &mockRepository{users: make(map[string]domain.User)}
}

func (m *mockRepository) Save(ctx context.Context, user domain.User) error {
	if m.saveErr != nil {
		return m.saveErr
	}
	if m.err != nil {
		return m.err
	}
	m.users[user.Email().String()] = user
	return nil
}

func (m *mockRepository) FindByEmail(ctx context.Context, email domain.Email) (domain.User, error) {
	if m.err != nil {
		return domain.User{}, m.err
	}
	user, ok := m.users[email.String()]
	if !ok {
		return domain.User{}, domain.ErrUserNotFound
	}
	return user, nil
}

func (m *mockRepository) FindByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	if m.err != nil {
		return domain.User{}, m.err
	}
	for _, u := range m.users {
		if u.ID() == id {
			return u, nil
		}
	}
	return domain.User{}, domain.ErrUserNotFound
}

func (m *mockRepository) FindAccountNames(ctx context.Context, ids []uuid.UUID) ([]ports.AccountName, error) {
	names := make([]ports.AccountName, 0, len(ids))
	if len(ids) == 0 {
		return names, nil
	}
	if m.err != nil {
		return nil, m.err
	}

	for _, user := range m.users {
		if slices.Contains(ids, user.ID()) {
			names = append(names, ports.AccountName{
				UserID:   user.ID(),
				FullName: user.FullName().String(),
			})
		}
	}
	return names, nil
}

// mockTokenManager реализует ports.TokenManager
type mockTokenManager struct {
	generateErr error
	validateErr error
	role        string
}

func (m mockTokenManager) Generate(ctx context.Context, userID string, role string) (string, error) {
	if m.generateErr != nil {
		return "", m.generateErr
	}
	return "test-token", nil
}

func (m mockTokenManager) Validate(ctx context.Context, token string) (ports.UserInfo, error) {
	if m.validateErr != nil {
		return ports.UserInfo{}, m.validateErr
	}
	if token == "" {
		return ports.UserInfo{}, errors.New("empty token")
	}
	role := m.role
	if role == "" {
		role = "user"
	}
	return ports.UserInfo{UserID: "user-id", Role: role}, nil
}

// mockRefreshTokenRepository реализует ports.RefreshTokenRepository.
type mockRefreshTokenRepository struct {
	tokens map[string]string // token → userID

	saveErr      error
	getErr       error
	deleteErr    error
	deleteAllErr error
}

func newMockRefreshTokenRepository() *mockRefreshTokenRepository {
	return &mockRefreshTokenRepository{tokens: make(map[string]string)}
}

func (m *mockRefreshTokenRepository) Save(
	ctx context.Context,
	token domain.RefreshToken,
	userID string,
	ttl time.Duration,
) error {
	if m.saveErr != nil {
		return m.saveErr
	}
	m.tokens[token.String()] = userID
	return nil
}

func (m *mockRefreshTokenRepository) GetUserID(
	ctx context.Context,
	token domain.RefreshToken,
) (string, error) {
	if m.getErr != nil {
		return "", m.getErr
	}
	userID, ok := m.tokens[token.String()]
	if !ok {
		return "", domain.ErrInvalidRefreshToken
	}
	return userID, nil
}

func (m *mockRefreshTokenRepository) Delete(ctx context.Context, token domain.RefreshToken) error {
	if m.deleteErr != nil {
		return m.deleteErr
	}
	delete(m.tokens, token.String())
	return nil
}

func (m *mockRefreshTokenRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	if m.deleteAllErr != nil {
		return m.deleteAllErr
	}
	for tok, uid := range m.tokens {
		if uid == userID {
			delete(m.tokens, tok)
		}
	}
	return nil
}
