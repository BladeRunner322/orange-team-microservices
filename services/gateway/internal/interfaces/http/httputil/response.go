package httputil

import (
	"encoding/json"
	"net/http"
)

// SendJSON отправляет JSON-ответ с указанным статусом.
func SendJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if data != nil {
		_ = json.NewEncoder(w).Encode(data)
	}
}

// ErrorResponse — JSON-ответ Gateway с сообщением об ошибке.
type ErrorResponse struct {
	Error string `json:"error" validate:"required"`
}

// SendError отправляет JSON-ошибку с указанным статусом.
func SendError(w http.ResponseWriter, status int, message string) {
	SendJSON(w, status, ErrorResponse{Error: message})
}
