package habits

import "time"

// CreateHabitRequest — тело запроса POST /habits.
type CreateHabitRequest struct {
	Name        string `json:"name" validate:"required,min=1,max=100"`
	Description string `json:"description" validate:"max=500" extensions:"x-nullable"`
}

// PatchHabitRequest — тело запроса PATCH /habits/{habitId}.
// Пропущенные поля и поля со значением null сохраняют прежние значения.
type PatchHabitRequest struct {
	Name        *string `json:"name" validate:"omitempty,min=1,max=100" extensions:"x-nullable"`
	Description *string `json:"description" validate:"omitempty,max=500" extensions:"x-nullable"`
}

// CompleteHabitRequest — тело запроса POST /habits/{id}/complete.
type CompleteHabitRequest struct {
	Date string `json:"date" validate:"omitempty,datetime=2006-01-02" format:"date" extensions:"x-nullable"`
}

// UncompleteHabitRequest — тело запроса DELETE /habits/{id}/complete.
type UncompleteHabitRequest struct {
	Date string `json:"date" validate:"omitempty,datetime=2006-01-02" format:"date" extensions:"x-nullable"`
}

// HabitResponse — HTTP-представление привычки.
type HabitResponse struct {
	ID             string     `json:"id" format:"uuid" validate:"required"`
	UserID         string     `json:"user_id" format:"uuid" validate:"required"`
	Name           string     `json:"name" validate:"required"`
	Description    string     `json:"description" validate:"required"`
	Streak         int        `json:"streak" validate:"required"`
	CompletedToday bool       `json:"completed_today" validate:"required"`
	IsDeleted      bool       `json:"is_deleted" validate:"required"`
	CreatedAt      time.Time  `json:"created_at" format:"date-time" validate:"required"`
	UpdatedAt      *time.Time `json:"updated_at,omitempty" format:"date-time"`
}

// CompletionResponse — HTTP-представление отметки.
type CompletionResponse struct {
	HabitID   string    `json:"habit_id" format:"uuid" validate:"required"`
	Date      string    `json:"date" format:"date" validate:"required"`
	CreatedAt time.Time `json:"created_at" format:"date-time" validate:"required"`
}
