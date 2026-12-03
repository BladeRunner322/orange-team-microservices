package usecases

import (
	"context"

	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

type mockRepository struct {
	tops map[domain.PeriodKind]domain.Leaderboard
}

func (m *mockRepository) Get(kind domain.PeriodKind) (domain.Leaderboard, bool) {
	top, ok := m.tops[kind]
	return top, ok
}

func (m *mockRepository) Save(kind domain.PeriodKind, top domain.Leaderboard) {
	if m.tops == nil {
		m.tops = make(map[domain.PeriodKind]domain.Leaderboard)
	}

	m.tops[kind] = top
}

type mockWorkoutsClient struct {
	scores []ports.UserScore
	err    error

	gotPeriod domain.Period
	gotLimit  int
}

func (m *mockWorkoutsClient) GetTop(
	_ context.Context,
	period domain.Period,
	limit int,
) ([]ports.UserScore, error) {
	m.gotPeriod = period
	m.gotLimit = limit

	if m.err != nil {
		return nil, m.err
	}

	return m.scores, nil
}
