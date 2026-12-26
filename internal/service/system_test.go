package service

import (
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestAPIDocsDefaultsToEnabled(t *testing.T) {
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

	s := NewSystemService(repository.NewSettingRepository(db), nil, nil, nil, nil, nil)
	status, err := s.GetStatus()
	if err != nil || !status.APIDocsEnabled {
		t.Fatalf("missing setting should default to enabled: %+v, %v", status, err)
	}
	settings, err := s.GetSettings()
	if err != nil || !settings.APIDocsEnabled {
		t.Fatalf("settings should default to enabled: %+v, %v", settings, err)
	}

	settings.APIDocsEnabled = false
	if err := s.UpdateSettings(settings); err != nil {
		t.Fatalf("disable api docs: %v", err)
	}
	status, err = s.GetStatus()
	if err != nil || status.APIDocsEnabled {
		t.Fatalf("disabled setting should be returned: %+v, %v", status, err)
	}
}
