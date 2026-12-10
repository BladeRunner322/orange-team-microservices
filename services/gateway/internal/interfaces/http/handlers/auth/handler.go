package auth

import (
	"encoding/json"
	"net/http"

	"github.com/go-playground/validator/v10"

	"github.com/BladeRunner322/orange-team-microservices/pkg/ctxkeys"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/application/ports"
	"github.com/BladeRunner322/orange-team-microservices/services/gateway/internal/interfaces/http/httputil"
)

var validate = validator.New()

// RegisterHandler возвращает обработчик POST /register.
func RegisterHandler(authClient ports.AuthClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req RegisterRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := authClient.Register(r.Context(), req.Email, req.Password, req.FullName)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		httputil.SendJSON(w, http.StatusCreated, resp)
	}
}

// LoginHandler возвращает обработчик POST /login.
func LoginHandler(authClient ports.AuthClientInterface, cookieMaxAge int, cookieSecure bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req LoginRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		if err := validate.Struct(req); err != nil {
			httputil.SendError(w, http.StatusBadRequest, err.Error())
			return
		}

		resp, err := authClient.Login(r.Context(), req.Email, req.Password)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		http.SetCookie(w, newRefreshCookie(resp.GetRefreshToken(), cookieMaxAge, cookieSecure))
		httputil.SendJSON(w, http.StatusOK, AccessTokenResponse{
			AccessToken: resp.GetAccessToken(),
			TokenType:   resp.GetTokenType(),
		})
	}
}

// RefreshHandler возвращает обработчик POST /refresh.
func RefreshHandler(authClient ports.AuthClientInterface, cookieMaxAge int, cookieSecure bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(refreshCookieName)
		if err != nil || cookie.Value == "" {
			httputil.SendError(w, http.StatusUnauthorized, "missing refresh token")
			return
		}

		resp, err := authClient.RefreshToken(r.Context(), cookie.Value)
		if err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		http.SetCookie(w, newRefreshCookie(resp.GetRefreshToken(), cookieMaxAge, cookieSecure))
		httputil.SendJSON(w, http.StatusOK, AccessTokenResponse{
			AccessToken: resp.GetAccessToken(),
			TokenType:   resp.GetTokenType(),
		})
	}
}

// LogoutHandler возвращает обработчик POST /logout.
func LogoutHandler(authClient ports.AuthClientInterface, cookieSecure bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(refreshCookieName)
		if err != nil || cookie.Value == "" {
			httputil.SendError(w, http.StatusUnauthorized, "missing refresh token")
			return
		}

		if err := authClient.Logout(r.Context(), cookie.Value); err != nil {
			code, msg := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, msg)
			return
		}

		http.SetCookie(w, newRefreshCookie("", -1, cookieSecure))
		httputil.SendJSON(w, http.StatusOK, map[string]string{"status": "logged out"})
	}
}

// GetAccountHandler возвращает имя текущего аккаунта.
func GetAccountHandler(authClient ports.AuthClientInterface) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID, ok := ctxkeys.UserIDFromContext(r.Context())
		if !ok || userID == "" {
			httputil.SendError(w, http.StatusUnauthorized, "missing user id")
			return
		}

		fullName, err := authClient.GetAccountName(r.Context(), userID)
		if err != nil {
			code, message := httputil.GrpcErrorToHTTP(err)
			httputil.SendError(w, code, message)
			return
		}

		httputil.SendJSON(w, http.StatusOK, map[string]string{"full_name": fullName})
	}
}
