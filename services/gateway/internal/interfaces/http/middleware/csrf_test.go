package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestCSRFMiddleware(t *testing.T) {
	const trustedOrigin = "http://localhost:5173"

	tests := []struct {
		name       string
		csrfHeader string
		origins    []string
		wantStatus int
	}{
		{
			name:       "доверенный Origin",
			csrfHeader: "1",
			origins:    []string{trustedOrigin},
			wantStatus: http.StatusNoContent,
		},
		{
			name:       "без Origin",
			csrfHeader: "1",
			wantStatus: http.StatusNoContent,
		},
		{
			name:       "чужой Origin",
			csrfHeader: "1",
			origins:    []string{"https://example.com"},
			wantStatus: http.StatusForbidden,
		},
		{
			name:       "без служебного заголовка",
			origins:    []string{trustedOrigin},
			wantStatus: http.StatusForbidden,
		},
		{
			name:       "неверное значение служебного заголовка",
			csrfHeader: "0",
			origins:    []string{trustedOrigin},
			wantStatus: http.StatusForbidden,
		},
		{
			name:       "пустой Origin",
			csrfHeader: "1",
			origins:    []string{""},
			wantStatus: http.StatusForbidden,
		},
		{
			name:       "Origin со значением null",
			csrfHeader: "1",
			origins:    []string{"null"},
			wantStatus: http.StatusForbidden,
		},
		{
			name:       "несколько заголовков Origin",
			csrfHeader: "1",
			origins:    []string{trustedOrigin, trustedOrigin},
			wantStatus: http.StatusForbidden,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/refresh", nil)
			if tt.csrfHeader != "" {
				req.Header.Set("X-CSRF-Protection", tt.csrfHeader)
			}
			for _, origin := range tt.origins {
				req.Header.Add("Origin", origin)
			}

			called := false
			next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				called = true
				w.WriteHeader(http.StatusNoContent)
			})

			rec := httptest.NewRecorder()
			CSRFMiddleware([]string{trustedOrigin})(next).ServeHTTP(rec, req)

			assert.Equal(t, tt.wantStatus, rec.Code)
			assert.Equal(t, tt.wantStatus == http.StatusNoContent, called)
		})
	}
}
