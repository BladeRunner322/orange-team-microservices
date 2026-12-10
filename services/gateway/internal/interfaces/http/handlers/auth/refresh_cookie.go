package auth

import "net/http"

const refreshCookieName = "refresh_token"

// newRefreshCookie создаёт cookie с одинаковыми атрибутами для выдачи,
// ротации и удаления. Для удаления передай пустой токен и maxAge = -1.
func newRefreshCookie(token string, maxAge int, secure bool) *http.Cookie {
	return &http.Cookie{
		Name:     refreshCookieName,
		Value:    token,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
	}
}
