package workouts

import "time"

// CreateWorkoutExerciseRequest — тело запроса POST /workouts/{workoutId}/exercises.
type CreateWorkoutExerciseRequest struct {
	ExerciseID string `json:"exercise_id" format:"uuid" validate:"required"`
	Weight     *int32 `json:"weight" format:"int32" validate:"omitempty,min=1,max=1000" extensions:"x-nullable"`
	Sets       *int32 `json:"sets" format:"int32" validate:"omitempty,min=1,max=100" extensions:"x-nullable"`
	Reps       *int32 `json:"reps" format:"int32" validate:"omitempty,min=1,max=1000" extensions:"x-nullable"`
	Duration   *int32 `json:"duration" format:"int32" validate:"omitempty,min=1,max=86400" extensions:"x-nullable"`
	Completed  bool   `json:"completed" default:"false" extensions:"x-nullable"`
}

// PatchWorkoutExerciseRequest — тело запроса PATCH для упражнения в тренировке.
type PatchWorkoutExerciseRequest struct {
	Weight    *int32 `json:"weight" format:"int32" validate:"omitempty,min=1,max=1000" extensions:"x-nullable"`
	Sets      *int32 `json:"sets" format:"int32" validate:"omitempty,min=1,max=100" extensions:"x-nullable"`
	Reps      *int32 `json:"reps" format:"int32" validate:"omitempty,min=1,max=1000" extensions:"x-nullable"`
	Duration  *int32 `json:"duration" format:"int32" validate:"omitempty,min=1,max=86400" extensions:"x-nullable"`
	Completed *bool  `json:"completed" extensions:"x-nullable"`
}

// WorkoutExerciseResponse — HTTP-представление упражнения в тренировке.
type WorkoutExerciseResponse struct {
	ID           string     `json:"id" format:"uuid" validate:"required"`
	Version      int32      `json:"version" format:"int32" validate:"required"`
	WorkoutID    string     `json:"workout_id" format:"uuid" validate:"required"`
	ExerciseID   string     `json:"exercise_id" format:"uuid" validate:"required"`
	Difficulty   int32      `json:"difficulty" format:"int32" validate:"required"`
	Weight       *int32     `json:"weight" format:"int32" validate:"required" extensions:"x-nullable"`
	Sets         *int32     `json:"sets" format:"int32" validate:"required" extensions:"x-nullable"`
	Reps         *int32     `json:"reps" format:"int32" validate:"required" extensions:"x-nullable"`
	Duration     *int32     `json:"duration" format:"int32" validate:"required" extensions:"x-nullable"`
	Completed    bool       `json:"completed" validate:"required"`
	ExerciseLoad int32      `json:"exercise_load" format:"int32" validate:"required"`
	CreatedAt    time.Time  `json:"created_at" format:"date-time" validate:"required"`
	UpdatedAt    *time.Time `json:"updated_at,omitempty" format:"date-time"`
}
