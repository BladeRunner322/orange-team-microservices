package exercises

import "time"

// CreateExerciseRequest — тело запроса POST /exercises.
type CreateExerciseRequest struct {
	Name        string `json:"name"        validate:"required,min=3,max=100"`
	Description string `json:"description" validate:"required,min=1,max=1000"`
	Difficulty  int32  `json:"difficulty"  validate:"required,min=1,max=10"`
	Type        string `json:"type"        validate:"required,oneof=weight duration"`
}

// PatchExerciseRequest — тело запроса PATCH /exercises/{exerciseId}.
// Пропущенное поле и null декодируются в nil и сохраняют прежнее значение.
type PatchExerciseRequest struct {
	Name        *string `json:"name" validate:"omitempty,min=3,max=100" extensions:"x-nullable"`
	Description *string `json:"description" validate:"omitempty,min=1,max=1000" extensions:"x-nullable"`
	Difficulty  *int32  `json:"difficulty" validate:"omitempty,min=1,max=10" format:"int32" extensions:"x-nullable"`
}

// ExerciseResponse — HTTP-представление упражнения.
type ExerciseResponse struct {
	ID          string     `json:"id" format:"uuid" validate:"required"`
	Name        string     `json:"name" validate:"required"`
	Description string     `json:"description" validate:"required"`
	Difficulty  int32      `json:"difficulty" format:"int32" validate:"required"`
	Type        string     `json:"type" validate:"required" enums:"weight,duration"`
	IsDeleted   bool       `json:"is_deleted" validate:"required"`
	CreatedAt   time.Time  `json:"created_at" format:"date-time" validate:"required"`
	UpdatedAt   *time.Time `json:"updated_at,omitempty" format:"date-time"`
}
