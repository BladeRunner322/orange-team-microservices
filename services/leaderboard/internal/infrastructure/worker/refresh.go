package worker

import (
	"context"
	"fmt"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/usecases"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
)

// RefreshWorker запускает обновление топов по расписанию.
type RefreshWorker struct {
	refresh  *usecases.RefreshLeaderboard
	interval time.Duration
	timeout  time.Duration
	logger   *logger.Logger
}

func NewRefreshWorker(
	refresh *usecases.RefreshLeaderboard,
	interval time.Duration,
	timeout time.Duration,
	log *logger.Logger,
) *RefreshWorker {
	return &RefreshWorker{
		refresh:  refresh,
		interval: interval,
		timeout:  timeout,
		logger:   log,
	}
}

// Run загружает топы при старте и обновляет их до отмены контекста.
func (w *RefreshWorker) Run(ctx context.Context) error {
	if w.interval <= 0 {
		return fmt.Errorf("refresh interval must be positive: %s", w.interval)
	}
	if w.timeout <= 0 {
		return fmt.Errorf("refresh timeout must be positive: %s", w.timeout)
	}

	w.refreshAll(ctx)

	ticker := time.NewTicker(w.interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			w.refreshAll(ctx)
		}
	}
}

// refreshAll последовательно обновляет топы за день, неделю и месяц.
func (w *RefreshWorker) refreshAll(ctx context.Context) {
	for _, kind := range []domain.PeriodKind{
		domain.PeriodDaily,
		domain.PeriodWeekly,
		domain.PeriodMonthly,
	} {
		if ctx.Err() != nil {
			return
		}

		refreshCtx, cancel := context.WithTimeout(ctx, w.timeout)
		err := w.refresh.Execute(refreshCtx, kind)
		cancel()

		if err != nil && ctx.Err() == nil {
			w.logger.Warn("failed to refresh leaderboard", "period_kind", string(kind), "error", err)
		}
	}
}
