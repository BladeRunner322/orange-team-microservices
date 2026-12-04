package bootstrap

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/internal/gen/api/workouts"
	grpcclient "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/client"
	grpcserver "github.com/BladeRunner322/orange-team-microservices/pkg/grpc/server"
	"github.com/BladeRunner322/orange-team-microservices/pkg/health"
	"github.com/BladeRunner322/orange-team-microservices/pkg/logger"
	"github.com/BladeRunner322/orange-team-microservices/pkg/pgconfig"
	"github.com/BladeRunner322/orange-team-microservices/pkg/postgres"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/config"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/application/usecases"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/infrastructure/clients"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/infrastructure/postgres_repo"
	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/interfaces/workoutsgrpc"
	trmpgx "github.com/avito-tech/go-transaction-manager/drivers/pgxv5/v2"
	trmmanager "github.com/avito-tech/go-transaction-manager/trm/v2/manager"
	"google.golang.org/grpc"
)

var _ ports.TransactionManager = (*trmmanager.Manager)(nil)

// App объединяет все компоненты приложения.
type App struct {
	grpcServer      *grpc.Server
	listener        net.Listener
	logger          *logger.Logger
	config          config.Config
	pool            *postgres.PgxPool
	httpServer      *http.Server
	profilesClient  *clients.ProfilesClient
	exercisesClient *clients.ExercisesClient
}

func New(cfg config.Config, log *logger.Logger) (*App, error) {
	ctx := context.Background()

	// ============================================================
	// 1. ПОДКЛЮЧЕНИЕ К POSTGRESQL
	// ============================================================
	pgCfg := pgconfig.MustLoad()
	pool, err := postgres.NewPgxPool(ctx, pgCfg)
	if err != nil {
		return nil, fmt.Errorf("connect to postgres: %w", err)
	}
	log.Info("postgres connection pool created")

	// ============================================================
	// 2. gRPC-КЛИЕНТЫ К ЗАВИСИМОСТЯМ (Profiles, Exercises)
	// ============================================================
	profilesClient, err := clients.NewProfilesClient(ctx, buildGRPCConfig(cfg.ProfilesGRPCAddr, cfg))
	if err != nil {
		return nil, fmt.Errorf("create profiles client: %w", err)
	}
	log.Info("profiles gRPC client created", "addr", cfg.ProfilesGRPCAddr)

	exercisesClient, err := clients.NewExercisesClient(ctx, buildGRPCConfig(cfg.ExercisesGRPCAddr, cfg))
	if err != nil {
		return nil, fmt.Errorf("create exercises client: %w", err)
	}
	log.Info("exercises gRPC client created", "addr", cfg.ExercisesGRPCAddr)

	// ============================================================
	// 3. РЕПОЗИТОРИИ (реализация для workouts)
	// ============================================================
	transactions, err := trmmanager.New(trmpgx.NewDefaultFactory(pool.Pool))
	if err != nil {
		pool.Close()
		return nil, fmt.Errorf("create transaction manager: %w", err)
	}

	workoutRepo := postgres_repo.NewWorkoutRepository(pool.Pool, trmpgx.DefaultCtxGetter, pool.OpTimeout())
	exerciseRepo := postgres_repo.NewWorkoutExerciseRepository(pool.Pool, trmpgx.DefaultCtxGetter, pool.OpTimeout())

	// ============================================================
	// 4. USE CASES
	// ============================================================
	createWorkoutUC := usecases.NewCreateWorkout(workoutRepo, profilesClient, log)
	getWorkoutUC := usecases.NewGetWorkout(workoutRepo, log)
	getWorkoutsUC := usecases.NewGetWorkouts(workoutRepo, log)
	patchWorkoutUC := usecases.NewPatchWorkout(workoutRepo, exerciseRepo, transactions, log)
	deleteWorkoutUC := usecases.NewDeleteWorkout(workoutRepo, log)
	createWorkoutExerciseUC := usecases.NewCreateWorkoutExercise(workoutRepo, exerciseRepo, exercisesClient, transactions, log)
	getWorkoutExercisesUC := usecases.NewGetWorkoutExercises(workoutRepo, exerciseRepo, log)
	patchWorkoutExerciseUC := usecases.NewPatchWorkoutExercise(workoutRepo, exerciseRepo, exercisesClient, transactions, log)
	deleteWorkoutExerciseUC := usecases.NewDeleteWorkoutExercise(workoutRepo, exerciseRepo, transactions, log)
	getUserScoreUC := usecases.NewGetUserScore(workoutRepo, log)
	getTopScoresUC := usecases.NewGetTopScores(workoutRepo, log)
	log.Info("use cases initialized")

	// ============================================================
	// 5. gRPC СЕРВЕР С ИНТЕРСЕПТОРАМИ
	// ============================================================
	s, err := grpcserver.New(grpcserver.Config{
		EnableTLS:        cfg.EnableTLS,
		TLSCertFile:      cfg.TLSCertFile,
		TLSKeyFile:       cfg.TLSKeyFile,
		EnableReflection: cfg.EnableReflection,
		WithUserID:       true, // Workouts читает user_id из metadata
		Logger:           log,
	})
	if err != nil {
		return nil, fmt.Errorf("create grpc server: %w", err)
	}

	// Регистрация gRPC-сервиса
	workouts.RegisterWorkoutsServiceServer(s, workoutsgrpc.NewServer(
		createWorkoutUC, getWorkoutUC, getWorkoutsUC, patchWorkoutUC, deleteWorkoutUC,
		createWorkoutExerciseUC, getWorkoutExercisesUC, patchWorkoutExerciseUC, deleteWorkoutExerciseUC,
		getUserScoreUC, getTopScoresUC,
	))
	log.Info("gRPC server registered")

	// ============================================================
	// 6. gRPC ЛИСТЕНЕР
	// ============================================================
	lis, err := net.Listen("tcp", cfg.GRPCPort)
	if err != nil {
		return nil, fmt.Errorf("failed to listen: %w", err)
	}
	log.Info("gRPC listener created", "addr", cfg.GRPCPort)

	// ============================================================
	// 7. HTTP СЕРВЕР (HEALTHCHECK + METRICS + READINESS)
	// ============================================================
	healthMux := http.NewServeMux()
	healthMux.HandleFunc("/health", health.HealthHandler("workouts"))
	healthMux.HandleFunc("/ready", health.ReadyHandler(map[string]health.Check{
		"postgres":  health.PostgresCheck(pool),
		"profiles":  profilesClient.IsHealthy,
		"exercises": exercisesClient.IsHealthy,
	}))
	healthMux.Handle("/metrics", health.MetricsHandler())

	httpSrv := &http.Server{
		Addr:         cfg.HTTPPort,
		Handler:      healthMux,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 5 * time.Second,
	}

	// Запускаем HTTP-сервер в горутине
	go func() {
		log.Info("HTTP server listening", "addr", cfg.HTTPPort, "endpoints", "/health, /ready, /metrics")
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Error("HTTP server failed", "error", err)
		}
	}()

	// ============================================================
	// 8. СБОРКА APP
	// ============================================================
	return &App{
		grpcServer:      s,
		listener:        lis,
		logger:          log,
		config:          cfg,
		pool:            pool,
		httpServer:      httpSrv,
		profilesClient:  profilesClient,
		exercisesClient: exercisesClient,
	}, nil
}

// ============================================================
// ЗАПУСК gRPC СЕРВЕРА
// ============================================================
func (a *App) Run() error {
	a.logger.Info("Workouts service listening", "addr", a.config.GRPCPort)
	return a.grpcServer.Serve(a.listener)
}

// ============================================================
// GRACEFUL SHUTDOWN (ОСТАНОВКА gRPC СЕРВЕРА)
// ============================================================
// Дожидается завершения текущих запросов, затем останавливает сервер.
func (a *App) GracefulStop() {
	a.grpcServer.GracefulStop()
}

// ============================================================
// ПРИНУДИТЕЛЬНАЯ ОСТАНОВКА gRPC СЕРВЕРА
// ============================================================
// Используется при таймауте graceful shutdown.
func (a *App) Stop() {
	a.grpcServer.Stop()
}

// ============================================================
// ЗАКРЫТИЕ РЕСУРСОВ (gRPC, HTTP, CLIENTS, БД)
// ============================================================
// Закрывается в обратном порядке: сначала HTTP, потом клиенты, потом БД.
func (a *App) Close() {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if a.httpServer != nil {
		if err := a.httpServer.Shutdown(ctx); err != nil {
			a.logger.Error("HTTP server shutdown error", "error", err)
		}
	}

	if a.profilesClient != nil {
		a.profilesClient.Close()
	}

	if a.exercisesClient != nil {
		a.exercisesClient.Close()
	}

	if a.pool != nil {
		a.pool.Close()
	}

	a.logger.Info("all resources closed")
}

// buildGRPCConfig собирает grpcclient.Config для одного downstream.
//
// CB/Retry-параметры общие для обоих клиентов (Profiles и Exercises),
// Target — разный. Retry-whitelist (cfg.RetryIdempotentMethods) содержит
// методы обоих сервисов; клиент ретраит только те, что в списке
// и совпадают с его вызовом (см. pkg/grpc/interceptors/retry.go).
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
