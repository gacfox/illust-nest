package middleware

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"illust-nest/internal/config"

	"github.com/gin-gonic/gin"
)

type fakeAPIKeyAuthenticator struct{}

func (fakeAPIKeyAuthenticator) AuthenticateAPIKey(rawKey string) (*APIKeyIdentity, error) {
	if rawKey != "in_sk_valid" {
		return nil, errors.New("invalid key")
	}
	return &APIKeyIdentity{UserID: 1, Username: "admin", APIKeyID: 7}, nil
}

func TestAPIKeyAuthenticationScope(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/resource", AuthWithAPIKey(fakeAPIKeyAuthenticator{}), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"user_id": c.GetUint("user_id"), "api_key_id": c.GetUint("api_key_id")})
	})
	r.GET("/jwt-only", Auth(), func(c *gin.Context) { c.Status(http.StatusOK) })

	response := performAuthRequest(r, "/resource", "in_sk_valid")
	if response.Code != http.StatusOK {
		t.Fatalf("resource route should accept api key, got %d", response.Code)
	}

	response = performAuthRequest(r, "/resource", "in_sk_invalid")
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("invalid api key should be rejected, got %d", response.Code)
	}

	response = performAuthRequest(r, "/jwt-only", "in_sk_valid")
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("JWT-only route should reject api key, got %d", response.Code)
	}
}

func TestJWTAuthenticationStillWorks(t *testing.T) {
	config.GlobalConfig.JWT.Secret = "test-secret"
	config.GlobalConfig.JWT.ExpireHours = 1
	token, _, err := GenerateToken(1, "admin")
	if err != nil {
		t.Fatalf("generate token: %v", err)
	}

	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/resource", AuthWithAPIKey(fakeAPIKeyAuthenticator{}), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})
	response := performAuthRequest(r, "/resource", token)
	if response.Code != http.StatusOK {
		t.Fatalf("resource route should still accept JWT, got %d", response.Code)
	}
}

func performAuthRequest(r http.Handler, path, token string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	r.ServeHTTP(response, req)
	return response
}
