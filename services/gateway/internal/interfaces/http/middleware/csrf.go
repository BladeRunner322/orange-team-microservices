package middleware

import (
	"net/http"
	"slices"

	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

// CSRFMiddleware проверяет заголовок клиента и Origin запросов авторизации.
func CSRFMiddleware(trustedOrigins []string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("X-CSRF-Protection") != "1" {
				httputil.SendError(w, http.StatusForbidden, "invalid CSRF protection header")
				return
			}

			origins := r.Header.Values("Origin")
			if len(origins) > 0 &&
				(len(origins) != 1 || origins[0] == "" || origins[0] == "null" ||
					!slices.Contains(trustedOrigins, origins[0])) {
				httputil.SendError(w, http.StatusForbidden, "untrusted origin")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
