package auth

// RegisterRequest — тело запроса POST /register.
type RegisterRequest struct {
	Email    string `json:"email" validate:"required,email" format:"email"`
	Password string `json:"password"  validate:"required,min=8"`
	FullName string `json:"full_name" validate:"required,min=2,max=100"`
}

// LoginRequest — тело запроса POST /login.
type LoginRequest struct {
	Email    string `json:"email" validate:"required,email" format:"email"`
	Password string `json:"password" validate:"required"`
}

// AccessTokenResponse — HTTP-ответ с токеном доступа.
type AccessTokenResponse struct {
	AccessToken string `json:"access_token" validate:"required"`
	TokenType   string `json:"token_type" validate:"required" enums:"Bearer"`
}

// LogoutResponse — HTTP-ответ об успешном завершении сессии.
type LogoutResponse struct {
	Status string `json:"status" validate:"required" enums:"logged out"`
}

// RegisterResponse — HTTP-ответ после регистрации.
type RegisterResponse struct {
	ID       string `json:"id,omitempty" format:"uuid"`
	Email    string `json:"email,omitempty" format:"email"`
	FullName string `json:"full_name,omitempty"`
}

// AccountResponse — HTTP-ответ с именем текущего аккаунта.
type AccountResponse struct {
	FullName string `json:"full_name" validate:"required"`
}
