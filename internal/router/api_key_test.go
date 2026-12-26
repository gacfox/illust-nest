package router

import (
	"bytes"
	"encoding/json"
	"fmt"
	"illust-nest/internal/config"
	"illust-nest/internal/database"
	"illust-nest/internal/middleware"
	"illust-nest/internal/model"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestAPIKeyRouterIntegration(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get database: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)

	previousDB := database.DB
	previousConfig := config.GlobalConfig
	t.Cleanup(func() {
		database.DB = previousDB
		config.GlobalConfig = previousConfig
	})
	database.DB = db
	config.GlobalConfig.JWT.Secret = "router-test-secret"
	config.GlobalConfig.JWT.ExpireHours = 1
	if err := database.AutoMigrate(); err != nil {
		t.Fatalf("migrate database: %v", err)
	}

	admin := &model.User{Username: "admin", PasswordHash: "not-used"}
	if err := db.Create(admin).Error; err != nil {
		t.Fatalf("create administrator: %v", err)
	}
	jwtToken, _, err := middleware.GenerateToken(admin.ID, admin.Username)
	if err != nil {
		t.Fatalf("generate JWT: %v", err)
	}

	gin.SetMode(gin.TestMode)
	r := Setup()

	response := performJSONRequest(r, http.MethodPost, "/api/api-keys", jwtToken, `{"name":"Integration Agent"}`)
	if response.Code != http.StatusOK {
		t.Fatalf("create api key: status=%d body=%s", response.Code, response.Body.String())
	}
	var created struct {
		Data struct {
			ID  uint   `json:"id"`
			Key string `json:"key"`
		} `json:"data"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Data.ID == 0 || !strings.HasPrefix(created.Data.Key, middleware.APIKeyTokenPrefix) {
		t.Fatalf("unexpected create response: %s", response.Body.String())
	}

	response = performJSONRequest(r, http.MethodGet, "/api/api-keys", jwtToken, "")
	if response.Code != http.StatusOK {
		t.Fatalf("list api keys: status=%d body=%s", response.Code, response.Body.String())
	}
	if strings.Contains(response.Body.String(), created.Data.Key) || strings.Contains(response.Body.String(), "key_hash") {
		t.Fatalf("list response leaked secret material: %s", response.Body.String())
	}

	response = performJSONRequest(r, http.MethodGet, "/api/auth/me", created.Data.Key, "")
	if response.Code != http.StatusOK {
		t.Fatalf("api key should authenticate /me: status=%d body=%s", response.Code, response.Body.String())
	}
	response = performJSONRequest(r, http.MethodGet, "/api/works", created.Data.Key, "")
	if response.Code != http.StatusOK {
		t.Fatalf("api key should access resource routes: status=%d body=%s", response.Code, response.Body.String())
	}

	response = performJSONRequest(r, http.MethodGet, "/api/api-keys", created.Data.Key, "")
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("api key must not manage api keys: status=%d", response.Code)
	}
	response = performJSONRequest(r, http.MethodPost, "/api/auth/refresh", created.Data.Key, "")
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("api key must not refresh JWT: status=%d", response.Code)
	}
	response = performJSONRequest(r, http.MethodPut, "/api/auth/reset-password", created.Data.Key, `{"new_password":"new-secret"}`)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("api key must not reset password: status=%d", response.Code)
	}

	response = performJSONRequest(r, http.MethodDelete, fmt.Sprintf("/api/api-keys/%d", created.Data.ID), jwtToken, "")
	if response.Code != http.StatusOK {
		t.Fatalf("revoke api key: status=%d body=%s", response.Code, response.Body.String())
	}
	response = performJSONRequest(r, http.MethodGet, "/api/auth/me", created.Data.Key, "")
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("revoked api key should be rejected: status=%d", response.Code)
	}
}

func performJSONRequest(r http.Handler, method, path, token, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	req.Header.Set("Authorization", "Bearer "+token)
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	response := httptest.NewRecorder()
	r.ServeHTTP(response, req)
	return response
}
