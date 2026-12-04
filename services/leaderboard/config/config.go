// Package config загружает конфигурацию Leaderboard из переменных окружения.
package config

import (
	"fmt"
	"time"

	"github.com/kelseyhightower/envconfig"
)

type Config struct {
	GRPCPort string `envconfig:"GRPC_PORT" default:":50056"`
	HTTPPort string `envconfig:"HTTP_PORT" default:":8080"`

	// Исходящий gRPC-клиент Workouts.
	WorkoutsGRPCAddr  string        `envconfig:"WORKOUTS_GRPC_ADDR" required:"true"`
	GRPCClientTLSMode string        `envconfig:"GRPC_CLIENT_TLS_MODE" default:"insecure"`
	Timeout           time.Duration `envconfig:"LEADERBOARD_TIMEOUT" default:"5s"`

	// ============================================================
	//  Circuit Breaker (ADR-020).
	// ============================================================

	// CBEnabled включает Circuit Breaker на gRPC-клиенте Workouts.
	CBEnabled bool `envconfig:"LEADERBOARD_CB_ENABLED" default:"true"`

	// CBMaxRequests — сколько запросов пропустить в half-open.
	CBMaxRequests uint32 `envconfig:"LEADERBOARD_CB_MAX_REQUESTS" default:"1"`

	// CBInterval — окно подсчёта ошибок.
	CBInterval time.Duration `envconfig:"LEADERBOARD_CB_INTERVAL" default:"60s"`

	// CBTimeout — сколько breaker находится в OPEN до half-open.
	CBTimeout time.Duration `envconfig:"LEADERBOARD_CB_TIMEOUT" default:"30s"`

	// CBMinRequests — минимум запросов в окне для расчёта доли ошибок.
	CBMinRequests uint32 `envconfig:"LEADERBOARD_CB_MIN_REQUESTS" default:"10"`

	// CBErrorRate — доля ошибок, при превышении которой breaker переходит в OPEN.
	CBErrorRate float64 `envconfig:"LEADERBOARD_CB_ERROR_RATE" default:"0.5"`

	// ============================================================
	//  Retry (ADR-020).
	// ============================================================

	// RetryEnabled включает повторные попытки для методов из списка.
	RetryEnabled bool `envconfig:"LEADERBOARD_RETRY_ENABLED" default:"true"`

	// RetryMaxAttempts — максимум попыток, включая первую.
	RetryMaxAttempts uint32 `envconfig:"LEADERBOARD_RETRY_MAX_ATTEMPTS" default:"3"`

	// RetryBaseDelay — начальная задержка между попытками.
	RetryBaseDelay time.Duration `envconfig:"LEADERBOARD_RETRY_BASE_DELAY" default:"100ms"`

	// RetryMaxDelay — максимальная задержка между попытками.
	RetryMaxDelay time.Duration `envconfig:"LEADERBOARD_RETRY_MAX_DELAY" default:"1s"`

	// RetryIdempotentMethods — список методов чтения через запятую.
	// Формат: "/package.Service/Method".
	RetryIdempotentMethods []string `envconfig:"LEADERBOARD_RETRY_IDEMPOTENT_METHODS"`

	// Обновление топов.
	TopLimit        int           `envconfig:"LEADERBOARD_TOP_LIMIT" default:"100"`
	RefreshInterval time.Duration `envconfig:"LEADERBOARD_REFRESH_INTERVAL" default:"1m"`
	RefreshTimeout  time.Duration `envconfig:"LEADERBOARD_REFRESH_TIMEOUT" default:"10s"`

	EnableReflection bool   `envconfig:"ENABLE_REFLECTION" default:"false"`
	EnableTLS        bool   `envconfig:"ENABLE_TLS" default:"false"`
	TLSCertFile      string `envconfig:"TLS_CERT_FILE" default:""`
	TLSKeyFile       string `envconfig:"TLS_KEY_FILE" default:""`
}

func Load() (Config, error) {
	var cfg Config
	if err := envconfig.Process("", &cfg); err != nil {
		return Config{}, fmt.Errorf("process service config: %w", err)
	}
	return cfg, nil
}

func MustLoad() Config {
	cfg, err := Load()
	if err != nil {
		panic(fmt.Errorf("get service config: %w", err))
	}
	return cfg
}
