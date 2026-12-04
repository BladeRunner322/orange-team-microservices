package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/leaderboard"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	grpcserver "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/server"
	"github.com/BladeRunner322/orange-team-microservices/pkg/health"
	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/config"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/application/usecases"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/domain"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/infrastructure/clients"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/infrastructure/memory_repo"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/infrastructure/worker"
	"github.com/BladeRunner322/orange-team-microservices/services/leaderboard/internal/interfaces/leaderboardgrpc"
	"google.golang.org/grpc"
)

// App объединяет все компоненты приложения.
type App struct {
	grpcServer     *grpc.Server
	listener       net.Listener
	logger         *logger.Logger
	httpServer     *http.Server
	workoutsClient *clients.WorkoutsClient
	cancelWorker   context.CancelFunc
	workerDone     <-chan struct{}
}

func New(cfg config.Config, log *logger.Logger) (*App, error) {
	ctx := context.Background()

	// ============================================================
	// 1. gRPC-КЛИЕНТ К ЗАВИСИМОСТИ (Workouts)
	// ============================================================
	workoutsClient, err := clients.NewWorkoutsClient(ctx, buildGRPCConfig(cfg.WorkoutsGRPCAddr, cfg))
	if err != nil {
		return nil, fmt.Errorf("create workouts client: %w", err)
	}
	log.Info("workouts gRPC client created", "addr", cfg.WorkoutsGRPCAddr)

	// ============================================================
	// 2. РЕПОЗИТОРИЙ ТОПОВ В ПАМЯТИ
	// ============================================================
	repo := memory_repo.NewRepository()

	// ============================================================
	// 3. USE CASES И ВОРКЕР ОБНОВЛЕНИЯ
	// ============================================================
	getLeaderboardUC := usecases.NewGetLeaderboard(repo, log)
	refreshLeaderboardUC := usecases.NewRefreshLeaderboard(workoutsClient, repo, cfg.TopLimit, log)
	refreshWorker := worker.NewRefreshWorker(refreshLeaderboardUC, cfg.RefreshInterval, cfg.RefreshTimeout, log)

	// ============================================================
	// 4. gRPC-СЕРВЕР С ИНТЕРСЕПТОРАМИ
	// ============================================================
	s, err := grpcserver.New(grpcserver.Config{
		EnableTLS:        cfg.EnableTLS,
		TLSCertFile:      cfg.TLSCertFile,
		TLSKeyFile:       cfg.TLSKeyFile,
		EnableReflection: cfg.EnableReflection,
		Logger:           log,
	})
	if err != nil {
		workoutsClient.Close()
		return nil, fmt.Errorf("create grpc server: %w", err)
	}

	leaderboard.RegisterLeaderboardServiceServer(s, leaderboardgrpc.NewServer(getLeaderboardUC))
	log.Info("gRPC server registered")

	// ============================================================
	// 5. gRPC-ЛИСТЕНЕР
	// ============================================================
	lis, err := net.Listen("tcp", cfg.GRPCPort)
	if err != nil {
		workoutsClient.Close()
		return nil, fmt.Errorf("listen for grpc: %w", err)
	}

	// ============================================================
	// 6. HTTP-СЕРВЕР (HEALTHCHECK + METRICS + READINESS)
	// ============================================================
	httpListener, err := net.Listen("tcp", cfg.HTTPPort)
	if err != nil {
		_ = lis.Close()
		workoutsClient.Close()
		return nil, fmt.Errorf("listen for http: %w", err)
	}

	healthMux := http.NewServeMux()
	healthMux.HandleFunc("/health", health.HealthHandler("leaderboard"))
	healthMux.HandleFunc("/ready", health.ReadyHandler(map[string]health.Check{
		"rankings": func(ctx context.Context) error {
			for _, kind := range []domain.PeriodKind{
				domain.PeriodDaily,
				domain.PeriodWeekly,
				domain.PeriodMonthly,
			} {
				if _, err := getLeaderboardUC.Execute(ctx, kind); err != nil {
					return fmt.Errorf("%s ranking: %w", kind, err)
				}
			}
			return nil
		},
	}))
	healthMux.Handle("/metrics", health.MetricsHandler())

	httpSrv := &http.Server{
		Addr:         cfg.HTTPPort,
		Handler:      healthMux,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 5 * time.Second,
	}

	go func() {
		log.Info("HTTP server listening", "addr", httpListener.Addr())
		if err := httpSrv.Serve(httpListener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("HTTP server failed", "error", err)
		}
	}()

	// ============================================================
	// 7. ЗАПУСК ВОРКЕРА
	// ============================================================
	workerCtx, cancelWorker := context.WithCancel(ctx)
	workerDone := make(chan struct{})

	go func() {
		defer close(workerDone)

		if err := refreshWorker.Run(workerCtx); err != nil {
			log.Error("leaderboard refresh worker failed", "error", err)
		}
	}()

	// ============================================================
	// 8. СБОРКА APP
	// ============================================================
	return &App{
		grpcServer:     s,
		listener:       lis,
		logger:         log,
		httpServer:     httpSrv,
		workoutsClient: workoutsClient,
		cancelWorker:   cancelWorker,
		workerDone:     workerDone,
	}, nil
}

// Run запускает gRPC-сервер.
func (a *App) Run() error {
	a.logger.Info("Leaderboard service listening", "addr", a.listener.Addr())
	if err := a.grpcServer.Serve(a.listener); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
		return err
	}
	return nil
}

// GracefulStop дожидается завершения текущих gRPC-запросов.
func (a *App) GracefulStop() {
	a.grpcServer.GracefulStop()
}

// Stop принудительно останавливает gRPC-сервер.
func (a *App) Stop() {
	a.grpcServer.Stop()
}

// Close останавливает воркер и закрывает HTTP-сервер и клиент Workouts.
func (a *App) Close() {
	a.cancelWorker()
	<-a.workerDone

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := a.httpServer.Shutdown(ctx); err != nil {
		a.logger.Error("HTTP server shutdown error", "error", err)
	}

	a.workoutsClient.Close()
	a.logger.Info("all resources closed")
}

// buildGRPCConfig собирает настройки исходящего gRPC-клиента.
func buildGRPCConfig(target string, cfg config.Config) grpcclient.Config {
	return grpcclient.Config{
		Target:  target,
		TLSMode: grpcclient.TLSMode(cfg.GRPCClientTLSMode),
		Timeout: cfg.Timeout,

		// Circuit Breaker (ADR-020).
		CBEnabled:     cfg.CBEnabled,
		CBMaxRequests: cfg.CBMaxRequests,
		CBInterval:    cfg.CBInterval,
		CBTimeout:     cfg.CBTimeout,
		CBMinRequests: cfg.CBMinRequests,
		CBErrorRate:   cfg.CBErrorRate,

		// Retry (ADR-020).
		RetryEnabled:     cfg.RetryEnabled,
		RetryMaxAttempts: cfg.RetryMaxAttempts,
		RetryBaseDelay:   cfg.RetryBaseDelay,
		RetryMaxDelay:    cfg.RetryMaxDelay,
		RetryMethods:     cfg.RetryIdempotentMethods,
	}
}
