// Package ports — интерфейсы, которые usecases требуют от инфраструктуры.
package ports

import (
	"context"
	"time"

	"github.com/BladeRunner322/orange-team-microservices/services/workouts/internal/domain"
	"github.com/google/uuid"
)

// UserScore — сумма очков пользователя за выбранный период.
type UserScore struct {
	UserID uuid.UUID
	Score  int
}

// WorkoutRepository — работа с таблицей workouts.workouts.
type WorkoutRepository interface {
	Create(ctx context.Context, workout domain.Workout) (domain.Workout, error)
	GetByID(ctx context.Context, userID uuid.UUID, id uuid.UUID) (domain.Workout, error)
	GetByUserID(ctx context.Context, userID uuid.UUID) ([]domain.Workout, error)
	Update(ctx context.Context, workout domain.Workout) (domain.Workout, error)
	MarkDeleted(ctx context.Context, userID uuid.UUID, id uuid.UUID) error
	GetUserScore(ctx context.Context, userID uuid.UUID) (int, error)
	// GetTopScores возвращает до limit пользователей по убыванию суммы очков.
	// Начало периода включается, конец исключается.
	// При равных очках пользователи упорядочены по возрастанию userID.
	GetTopScores(ctx context.Context, start time.Time, end time.Time, limit int) ([]UserScore, error)
}

// WorkoutExerciseRepository — работа с таблицей workouts.workout_exercises.
type WorkoutExerciseRepository interface {
	Create(ctx context.Context, exercise domain.WorkoutExercise) (domain.WorkoutExercise, error)
	GetByID(ctx context.Context, workoutID uuid.UUID, id uuid.UUID) (domain.WorkoutExercise, error)
	ListByWorkout(ctx context.Context, workoutID uuid.UUID) ([]domain.WorkoutExercise, error)
	Update(ctx context.Context, exercise domain.WorkoutExercise) (domain.WorkoutExercise, error)
	Delete(ctx context.Context, workoutID uuid.UUID, id uuid.UUID) error
}
