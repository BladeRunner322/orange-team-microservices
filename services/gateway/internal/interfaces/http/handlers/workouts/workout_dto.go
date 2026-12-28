package workouts

import (
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/nullable"
)

// PatchWorkoutRequest — тело запроса PATCH /workouts/{workoutId}.
type PatchWorkoutRequest struct {
	Status    *string                  `json:"status" validate:"omitempty,oneof=planned in_progress completed cancelled" extensions:"x-nullable"`
	Intensity nullable.Nullable[int32] `json:"intensity" swaggertype:"integer" format:"int32" minimum:"1" maximum:"10" extensions:"x-nullable"`
}

// WorkoutResponse — HTTP-представление тренировки.
type WorkoutResponse struct {
	ID                       string     `json:"id" format:"uuid" validate:"required"`
	Version                  int32      `json:"version" format:"int32" validate:"required"`
	UserID                   string     `json:"user_id" format:"uuid" validate:"required"`
	Status                   string     `json:"status" validate:"required" enums:"planned,in_progress,completed,cancelled"`
	StartedAt                *time.Time `json:"started_at,omitempty" format:"date-time"`
	CompletedAt              *time.Time `json:"completed_at,omitempty" format:"date-time"`
	WorkoutScore             int32      `json:"workout_score" format:"int32" validate:"required"`
	Intensity                *int32     `json:"intensity" format:"int32" validate:"required" extensions:"x-nullable"`
	PersonalScoreCoefficient int32      `json:"personal_score_coefficient" format:"int32" validate:"required"`
	CreatedAt                time.Time  `json:"created_at" format:"date-time" validate:"required"`
	UpdatedAt                *time.Time `json:"updated_at,omitempty" format:"date-time"`
	IsDeleted                bool       `json:"is_deleted" validate:"required"`
}
