package middleware

import (
	"fmt"
	"strings"
	"time"

	"illust-nest/internal/config"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

const APIKeyTokenPrefix = "in_sk_"

type Claims struct {
	UserID   uint   `json:"user_id"`
	Username string `json:"username"`
	jwt.RegisteredClaims
}

type APIKeyIdentity struct {
	UserID   uint
	Username string
	APIKeyID uint
}

type APIKeyAuthenticator interface {
	AuthenticateAPIKey(rawKey string) (*APIKeyIdentity, error)
}

// Auth accepts only administrator JWTs. Use it for account and API key management.
func Auth() gin.HandlerFunc {
	return authWithAPIKey(nil)
}

// AuthWithAPIKey accepts either an administrator JWT or an active API key.
func AuthWithAPIKey(authenticator APIKeyAuthenticator) gin.HandlerFunc {
	return authWithAPIKey(authenticator)
}

func authWithAPIKey(authenticator APIKeyAuthenticator) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			abortWithUnauthorized(c, 2001, "Unauthorized")
			return
		}

		tokenString := strings.TrimPrefix(authHeader, "Bearer ")
		if tokenString == authHeader {
			abortWithUnauthorized(c, 2001, "Invalid authorization header format")
			return
		}

		if strings.HasPrefix(tokenString, APIKeyTokenPrefix) {
			if authenticator == nil {
				abortWithUnauthorized(c, 2003, "Invalid or revoked API key")
				return
			}
			identity, err := authenticator.AuthenticateAPIKey(tokenString)
			if err != nil {
				abortWithUnauthorized(c, 2003, "Invalid or revoked API key")
				return
			}
			c.Set("user_id", identity.UserID)
			c.Set("username", identity.Username)
			c.Set("api_key_id", identity.APIKeyID)
			c.Set("auth_type", "api_key")
			c.Next()
			return
		}

		token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(token *jwt.Token) (interface{}, error) {
			if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
			}
			return []byte(config.GlobalConfig.JWT.Secret), nil
		})

		if err != nil || !token.Valid {
			abortWithUnauthorized(c, 2003, "Invalid or expired token")
			return
		}

		claims, ok := token.Claims.(*Claims)
		if !ok {
			abortWithUnauthorized(c, 2003, "Invalid or expired token")
			return
		}
		c.Set("user_id", claims.UserID)
		c.Set("username", claims.Username)
		c.Set("auth_type", "jwt")
		c.Next()
	}
}

func abortWithUnauthorized(c *gin.Context, code int, message string) {
	c.JSON(401, gin.H{"code": code, "message": message, "data": nil})
	c.Abort()
}

func GenerateToken(userID uint, username string) (string, time.Time, error) {
	expireTime := time.Now().Add(time.Duration(config.GlobalConfig.JWT.ExpireHours) * time.Hour)

	claims := Claims{
		UserID:   userID,
		Username: username,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(expireTime),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenString, err := token.SignedString([]byte(config.GlobalConfig.JWT.Secret))
	if err != nil {
		return "", time.Time{}, err
	}

	return tokenString, expireTime, nil
}
