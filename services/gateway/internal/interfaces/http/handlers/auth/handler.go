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
//
// @Summary Зарегистрировать аккаунт
// @ID register
// @Tags Auth
// @Accept json
// @Produce json
// @Param registration body RegisterRequest true "Email, пароль и имя"
// @Success 201 {object} RegisterResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный JSON или поля запроса"
// @Failure 409 {object} httputil.ErrorResponse "Email уже занят"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при регистрации"
// @Failure 503 {object} httputil.ErrorResponse "Сервис авторизации временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса авторизации"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при регистрации"
// @Router /register [post]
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

		httputil.SendJSON(w, http.StatusCreated, RegisterResponse{
			ID:       resp.GetId(),
			Email:    resp.GetEmail(),
			FullName: resp.GetFullName(),
		})
	}
}

// LoginHandler возвращает обработчик POST /login.
//
// @Summary Войти в аккаунт
// @ID login
// @Tags Auth
// @Accept json
// @Produce json
// @Param X-CSRF-Protection header string true "Заголовок защиты от CSRF" Enums(1)
// @Param Origin header string false "Источник запроса. При наличии должен входить в список доверенных"
// @Param credentials body LoginRequest true "Email и пароль"
// @Success 200 {object} AccessTokenResponse
// @Header  200 {string} Set-Cookie "Cookie refresh_token с HttpOnly, SameSite=Lax, Path=/ и Max-Age. Атрибут Secure зависит от конфигурации Gateway"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный JSON или поля запроса"
// @Failure 401 {object} httputil.ErrorResponse "Неверный email или пароль"
// @Failure 403 {object} httputil.ErrorResponse "Проверка защиты от CSRF не пройдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при входе"
// @Failure 503 {object} httputil.ErrorResponse "Сервис авторизации временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса авторизации"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при входе"
// @Router /login [post]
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
//
// @Summary Обновить сессию
// @ID refreshSession
// @Tags Auth
// @Produce json
// @Security RefreshCookie
// @Param X-CSRF-Protection header string true "Заголовок защиты от CSRF" Enums(1)
// @Param Origin header string false "Источник запроса. При наличии должен входить в список доверенных"
// @Success 200 {object} AccessTokenResponse
// @Header  200 {string} Set-Cookie "Новая cookie refresh_token с HttpOnly, SameSite=Lax, Path=/ и Max-Age. Атрибут Secure зависит от конфигурации Gateway"
// @Failure 401 {object} httputil.ErrorResponse "Refresh token отсутствует или недействителен"
// @Failure 403 {object} httputil.ErrorResponse "Проверка защиты от CSRF не пройдена"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при обновлении сессии"
// @Failure 503 {object} httputil.ErrorResponse "Сервис авторизации временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса авторизации"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при обновлении сессии"
// @Router /refresh [post]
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
//
// @Summary Завершить сессию
// @ID logout
// @Tags Auth
// @Produce json
// @Security RefreshCookie
// @Param X-CSRF-Protection header string true "Заголовок защиты от CSRF" Enums(1)
// @Param Origin header string false "Источник запроса. При наличии должен входить в список доверенных"
// @Success 200 {object} LogoutResponse
// @Header  200 {string} Set-Cookie "Удаляет cookie refresh_token через Max-Age=0 с Path=/"
// @Failure 400 {object} httputil.ErrorResponse "Некорректный формат refresh token"
// @Failure 401 {object} httputil.ErrorResponse "Refresh token отсутствует"
// @Failure 403 {object} httputil.ErrorResponse "Проверка защиты от CSRF не пройдена"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при завершении сессии"
// @Failure 503 {object} httputil.ErrorResponse "Сервис авторизации временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса авторизации"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при завершении сессии"
// @Router /logout [post]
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
		httputil.SendJSON(w, http.StatusOK, LogoutResponse{Status: "logged out"})
	}
}

// GetAccountHandler возвращает имя текущего аккаунта.
//
// @Summary Получить имя текущего аккаунта
// @ID getCurrentAccount
// @Tags Auth
// @Produce json
// @Security BearerAuth
// @Success 200 {object} AccountResponse
// @Failure 400 {object} httputil.ErrorResponse "Некорректный идентификатор аккаунта"
// @Failure 401 {object} httputil.ErrorResponse "Требуется действительный access token"
// @Failure 404 {object} httputil.ErrorResponse "Аккаунт не найден"
// @Failure 429 {object} httputil.ErrorResponse "Превышен лимит запросов"
// @Header  429 {integer} Retry-After "Секунды до повторного запроса при срабатывании лимитера"
// @Failure 500 {object} httputil.ErrorResponse "Внутренняя ошибка при получении имени"
// @Failure 503 {object} httputil.ErrorResponse "Сервис авторизации временно недоступен"
// @Failure 504 {object} httputil.ErrorResponse "Истекло время ожидания сервиса авторизации"
// @Failure default {object} httputil.ErrorResponse "Другая ошибка при получении имени"
// @Router /account/me [get]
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

		httputil.SendJSON(w, http.StatusOK, AccountResponse{FullName: fullName})
	}
}
