package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	authpb "github.com/BladeRunner322/orange-team-microservices/internal/gen/api/auth"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestRegisterHandler(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		mock := &mockAuthClient{
			registerFunc: func(ctx context.Context, email, password, fullName string) (*authpb.RegisterResponse, error) {
				return &authpb.RegisterResponse{Id: "123", Email: email, FullName: fullName}, nil
			},
		}
		handler := RegisterHandler(mock)

		reqBody := RegisterRequest{Email: "test@example.com", Password: "password123", FullName: "Test User"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/register", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusCreated, rr.Code)
		var resp authpb.RegisterResponse
		err := json.Unmarshal(rr.Body.Bytes(), &resp)
		require.NoError(t, err)
		assert.Equal(t, "123", resp.Id)
		assert.Equal(t, "test@example.com", resp.Email)
	})

	t.Run("invalid email", func(t *testing.T) {
		mock := &mockAuthClient{}
		handler := RegisterHandler(mock)
		reqBody := RegisterRequest{Email: "invalid", Password: "password123", FullName: "Test"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/register", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusBadRequest, rr.Code)
		assert.Contains(t, rr.Body.String(), "failed on the 'email' tag")
	})

	t.Run("weak password", func(t *testing.T) {
		mock := &mockAuthClient{}
		handler := RegisterHandler(mock)
		reqBody := RegisterRequest{Email: "test@example.com", Password: "123", FullName: "Test"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/register", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusBadRequest, rr.Code)
		assert.Contains(t, rr.Body.String(), "failed on the 'min' tag")
	})

	t.Run("gRPC error", func(t *testing.T) {
		mock := &mockAuthClient{
			registerFunc: func(ctx context.Context, email, password, fullName string) (*authpb.RegisterResponse, error) {
				return nil, status.Error(codes.AlreadyExists, "email already exists")
			},
		}
		handler := RegisterHandler(mock)
		reqBody := RegisterRequest{Email: "test@example.com", Password: "password123", FullName: "Test"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/register", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusConflict, rr.Code)
		assert.Contains(t, rr.Body.String(), "email already exists")
	})
}

func TestLoginHandler(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		mock := &mockAuthClient{
			loginFunc: func(ctx context.Context, email, password string) (*authpb.LoginResponse, error) {
				return &authpb.LoginResponse{
					AccessToken:  "token",
					TokenType:    "Bearer",
					RefreshToken: "refresh-token",
				}, nil
			},
		}
		handler := LoginHandler(mock, 3600, true)
		reqBody := LoginRequest{Email: "test@example.com", Password: "pass"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/login", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusOK, rr.Code)
		assert.JSONEq(t, `{"access_token":"token","token_type":"Bearer"}`, rr.Body.String())

		cookies := rr.Result().Cookies()
		require.Len(t, cookies, 1)
		cookie := cookies[0]
		assert.Equal(t, "refresh_token", cookie.Name)
		assert.Equal(t, "refresh-token", cookie.Value)
		assert.Equal(t, "/", cookie.Path)
		assert.Equal(t, 3600, cookie.MaxAge)
		assert.True(t, cookie.HttpOnly)
		assert.True(t, cookie.Secure)
		assert.Equal(t, http.SameSiteLaxMode, cookie.SameSite)
	})

	t.Run("invalid email", func(t *testing.T) {
		mock := &mockAuthClient{}
		handler := LoginHandler(mock, 3600, true)
		reqBody := LoginRequest{Email: "invalid", Password: "pass"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/login", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusBadRequest, rr.Code)
		assert.Contains(t, rr.Body.String(), "failed on the 'email' tag")
	})

	t.Run("gRPC error", func(t *testing.T) {
		mock := &mockAuthClient{
			loginFunc: func(ctx context.Context, email, password string) (*authpb.LoginResponse, error) {
				return nil, status.Error(codes.Unauthenticated, "invalid credentials")
			},
		}
		handler := LoginHandler(mock, 3600, true)
		reqBody := LoginRequest{Email: "test@example.com", Password: "wrong"}
		jsonBody, _ := json.Marshal(reqBody)
		req := httptest.NewRequest(http.MethodPost, "/login", bytes.NewReader(jsonBody))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusUnauthorized, rr.Code)
		assert.Contains(t, rr.Body.String(), "invalid credentials")
	})
}

func TestRefreshHandler(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		mock := &mockAuthClient{
			refreshTokenFunc: func(_ context.Context, refreshToken string) (*authpb.RefreshTokenResponse, error) {
				assert.Equal(t, "old-refresh", refreshToken)
				return &authpb.RefreshTokenResponse{
					AccessToken:  "new-access",
					RefreshToken: "new-refresh",
					TokenType:    "Bearer",
				}, nil
			},
		}
		handler := RefreshHandler(mock, 3600, true)
		req := httptest.NewRequest(http.MethodPost, "/refresh", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: "old-refresh"})
		rr := httptest.NewRecorder()

		handler.ServeHTTP(rr, req)

		require.Equal(t, http.StatusOK, rr.Code)
		assert.JSONEq(t, `{"access_token":"new-access","token_type":"Bearer"}`, rr.Body.String())

		cookies := rr.Result().Cookies()
		require.Len(t, cookies, 1)
		cookie := cookies[0]
		assert.Equal(t, "refresh_token", cookie.Name)
		assert.Equal(t, "new-refresh", cookie.Value)
		assert.Equal(t, "/", cookie.Path)
		assert.Equal(t, 3600, cookie.MaxAge)
		assert.True(t, cookie.HttpOnly)
		assert.True(t, cookie.Secure)
		assert.Equal(t, http.SameSiteLaxMode, cookie.SameSite)
	})

	for _, tt := range []struct {
		name   string
		cookie *http.Cookie
	}{
		{name: "missing cookie"},
		{name: "empty cookie", cookie: &http.Cookie{Name: "refresh_token"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			mock := &mockAuthClient{
				refreshTokenFunc: func(_ context.Context, _ string) (*authpb.RefreshTokenResponse, error) {
					t.Fatal("Auth called without a refresh token")
					return nil, nil
				},
			}
			handler := RefreshHandler(mock, 3600, true)
			req := httptest.NewRequest(http.MethodPost, "/refresh", nil)
			if tt.cookie != nil {
				req.AddCookie(tt.cookie)
			}
			rr := httptest.NewRecorder()

			handler.ServeHTTP(rr, req)

			assert.Equal(t, http.StatusUnauthorized, rr.Code)
			assert.Contains(t, rr.Body.String(), "missing refresh token")
			assert.Empty(t, rr.Header().Values("Set-Cookie"))
		})
	}

	t.Run("invalid refresh token", func(t *testing.T) {
		mock := &mockAuthClient{
			refreshTokenFunc: func(_ context.Context, _ string) (*authpb.RefreshTokenResponse, error) {
				return nil, status.Error(codes.Unauthenticated, "invalid refresh token")
			},
		}
		handler := RefreshHandler(mock, 3600, true)
		req := httptest.NewRequest(http.MethodPost, "/refresh", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: "invalid-token"})
		rr := httptest.NewRecorder()

		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusUnauthorized, rr.Code)
		assert.Contains(t, rr.Body.String(), "invalid refresh token")
		assert.Empty(t, rr.Header().Values("Set-Cookie"))
	})
}

func TestLogoutHandler(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		mock := &mockAuthClient{
			logoutFunc: func(_ context.Context, refreshToken string) error {
				assert.Equal(t, "refresh-token", refreshToken)
				return nil
			},
		}
		handler := LogoutHandler(mock, true)
		req := httptest.NewRequest(http.MethodPost, "/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: "refresh-token"})
		rr := httptest.NewRecorder()

		handler.ServeHTTP(rr, req)

		require.Equal(t, http.StatusOK, rr.Code)
		assert.JSONEq(t, `{"status":"logged out"}`, rr.Body.String())

		cookies := rr.Result().Cookies()
		require.Len(t, cookies, 1)
		cookie := cookies[0]
		assert.Equal(t, "refresh_token", cookie.Name)
		assert.Empty(t, cookie.Value)
		assert.Equal(t, "/", cookie.Path)
		assert.Equal(t, -1, cookie.MaxAge)
		assert.True(t, cookie.HttpOnly)
		assert.True(t, cookie.Secure)
		assert.Equal(t, http.SameSiteLaxMode, cookie.SameSite)
	})

	for _, tt := range []struct {
		name   string
		cookie *http.Cookie
	}{
		{name: "missing cookie"},
		{name: "empty cookie", cookie: &http.Cookie{Name: "refresh_token"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			mock := &mockAuthClient{
				logoutFunc: func(_ context.Context, _ string) error {
					t.Fatal("Auth called without a refresh token")
					return nil
				},
			}
			handler := LogoutHandler(mock, true)
			req := httptest.NewRequest(http.MethodPost, "/logout", nil)
			if tt.cookie != nil {
				req.AddCookie(tt.cookie)
			}
			rr := httptest.NewRecorder()

			handler.ServeHTTP(rr, req)

			assert.Equal(t, http.StatusUnauthorized, rr.Code)
			assert.Contains(t, rr.Body.String(), "missing refresh token")
			assert.Empty(t, rr.Header().Values("Set-Cookie"))
		})
	}

	t.Run("gRPC error", func(t *testing.T) {
		mock := &mockAuthClient{
			logoutFunc: func(_ context.Context, _ string) error {
				return status.Error(codes.InvalidArgument, "invalid refresh token")
			},
		}
		handler := LogoutHandler(mock, true)
		req := httptest.NewRequest(http.MethodPost, "/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: "invalid-token"})
		rr := httptest.NewRecorder()

		handler.ServeHTTP(rr, req)

		assert.Equal(t, http.StatusBadRequest, rr.Code)
		assert.Contains(t, rr.Body.String(), "invalid refresh token")
		assert.Empty(t, rr.Header().Values("Set-Cookie"))
	})
}
