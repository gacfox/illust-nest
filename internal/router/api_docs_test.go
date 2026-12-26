package router

import (
	"illust-nest/internal/database"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestAPIDocsToggle(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get database: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	if err := db.AutoMigrate(&model.Setting{}); err != nil {
		t.Fatalf("migrate settings: %v", err)
	}

	previousDB := database.DB
	t.Cleanup(func() { database.DB = previousDB })
	database.DB = db
	settingRepo := repository.NewSettingRepository(db)
	if err := settingRepo.Set("api_docs_enabled", "true"); err != nil {
		t.Fatalf("enable api docs: %v", err)
	}

	gin.SetMode(gin.TestMode)
	r := Setup()
	response := performDocsRequest(r, "/openapi.yaml")
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "openapi: 3.0.3") {
		t.Fatalf("enabled docs should serve specification: status=%d body=%s", response.Code, response.Body.String())
	}
	response = performDocsRequest(r, "/api/system/status")
	if !strings.Contains(response.Body.String(), `"api_docs_enabled":true`) {
		t.Fatalf("status should report enabled docs: %s", response.Body.String())
	}

	if err := settingRepo.Set("api_docs_enabled", "false"); err != nil {
		t.Fatalf("disable api docs: %v", err)
	}
	response = performDocsRequest(r, "/openapi.yaml")
	if response.Code != http.StatusNotFound {
		t.Fatalf("disabled docs should return 404, got %d", response.Code)
	}
	response = performDocsRequest(r, "/api/system/status")
	if !strings.Contains(response.Body.String(), `"api_docs_enabled":false`) {
		t.Fatalf("status should report disabled docs: %s", response.Body.String())
	}
}

func performDocsRequest(r http.Handler, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	response := httptest.NewRecorder()
	r.ServeHTTP(response, req)
	return response
}
