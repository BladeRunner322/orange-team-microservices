package profiles

import (
	"time"

	"github.com/BladeRunner322/orange-team-microservices/pkg/nullable"
)

// PatchUserRequest — тело запроса PATCH /users/me.
// Nullable-поля позволяют отличить «не трогать» от «сбросить в NULL».
type PatchUserRequest struct {
	// Допустимые значения — male и female.
	Sex       nullable.Nullable[string]  `json:"sex" swaggertype:"string" enums:"male,female" extensions:"x-nullable"`
	WeightKg  nullable.Nullable[float64] `json:"weight_kg" swaggertype:"number" format:"double" minimum:"40" maximum:"150" extensions:"x-nullable"`
	BirthDate nullable.Nullable[string]  `json:"birth_date" swaggertype:"string" format:"date" extensions:"x-nullable"`
	HeightCm  nullable.Nullable[int32]   `json:"height_cm" swaggertype:"integer" format:"int32" minimum:"140" maximum:"210" extensions:"x-nullable"`
}

// UserProfileResponse — ответ с профилем пользователя.
type UserProfileResponse struct {
	UserID           string     `json:"user_id" format:"uuid" validate:"required"`
	Sex              string     `json:"sex,omitempty" enums:"male,female"`
	WeightKg         float64    `json:"weight_kg,omitempty" format:"double"`
	BirthDate        string     `json:"birth_date,omitempty" format:"date"`
	HeightCm         int32      `json:"height_cm,omitempty" format:"int32"`
	ProfileCompleted bool       `json:"profile_completed" validate:"required"`
	CreatedAt        time.Time  `json:"created_at" format:"date-time" validate:"required"`
	UpdatedAt        *time.Time `json:"updated_at,omitempty" format:"date-time"`
}

// GetUserResponse — профиль пользователя и суммарный балл за тренировки.
type GetUserResponse struct {
	UserProfileResponse

	WorkoutScore          int64 `json:"workout_score" format:"int64" validate:"required"`
	WorkoutScoreAvailable bool  `json:"workout_score_available" validate:"required"`
}
