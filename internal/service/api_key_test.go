package service

import (
	"errors"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func setupAPIKeyServiceTest(t *testing.T) (*APIKeyService, *repository.APIKeyRepository, *model.User) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get database: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	if err := db.AutoMigrate(&model.User{}, &model.APIKey{}); err != nil {
		t.Fatalf("migrate database: %v", err)
	}

	user := &model.User{Username: "admin", PasswordHash: "not-used"}
	if err := db.Create(user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	apiKeyRepo := repository.NewAPIKeyRepository(db)
	userRepo := repository.NewUserRepository(db)
	return NewAPIKeyService(apiKeyRepo, userRepo), apiKeyRepo, user
}

func TestAPIKeyLifecycle(t *testing.T) {
	s, repo, user := setupAPIKeyServiceTest(t)
	now := time.Date(2026, 12, 26, 12, 0, 0, 0, time.UTC)
	s.now = func() time.Time { return now }

	created, err := s.Create(user.ID, &CreateAPIKeyRequest{Name: "  External Agent  "})
	if err != nil {
		t.Fatalf("create api key: %v", err)
	}
	if !strings.HasPrefix(created.Key, "in_sk_") {
		t.Fatalf("unexpected key prefix: %q", created.Key)
	}
	if created.Name != "External Agent" {
		t.Fatalf("name was not trimmed: %q", created.Name)
	}

	stored, err := repo.FindByIDAndUserID(created.ID, user.ID)
	if err != nil {
		t.Fatalf("find stored key: %v", err)
	}
	if stored.KeyHash == created.Key || stored.KeyHash == "" {
		t.Fatal("plaintext key was not securely hashed")
	}

	identity, err := s.AuthenticateAPIKey(created.Key)
	if err != nil {
		t.Fatalf("authenticate api key: %v", err)
	}
	if identity.UserID != user.ID || identity.APIKeyID != created.ID {
		t.Fatalf("unexpected identity: %+v", identity)
	}
	stored, _ = repo.FindByIDAndUserID(created.ID, user.ID)
	if stored.LastUsedAt == nil || !stored.LastUsedAt.Equal(now) {
		t.Fatalf("last used time was not recorded: %v", stored.LastUsedAt)
	}

	s.now = func() time.Time { return now.Add(30 * time.Second) }
	if _, err := s.AuthenticateAPIKey(created.Key); err != nil {
		t.Fatalf("authenticate within throttle window: %v", err)
	}
	stored, _ = repo.FindByIDAndUserID(created.ID, user.ID)
	if !stored.LastUsedAt.Equal(now) {
		t.Fatal("last used time should be throttled")
	}

	s.now = func() time.Time { return now.Add(61 * time.Second) }
	if _, err := s.AuthenticateAPIKey(created.Key); err != nil {
		t.Fatalf("authenticate after throttle window: %v", err)
	}
	stored, _ = repo.FindByIDAndUserID(created.ID, user.ID)
	if !stored.LastUsedAt.Equal(now.Add(61 * time.Second)) {
		t.Fatal("last used time was not refreshed after throttle window")
	}

	items, err := s.List(user.ID)
	if err != nil || len(items) != 1 || items[0].Status != "active" {
		t.Fatalf("unexpected api key list: %+v, %v", items, err)
	}
	if err := s.Revoke(created.ID, user.ID); err != nil {
		t.Fatalf("revoke api key: %v", err)
	}
	if _, err := s.AuthenticateAPIKey(created.Key); !errors.Is(err, ErrInvalidAPIKey) {
		t.Fatalf("revoked key should be rejected, got %v", err)
	}
	if err := s.Revoke(created.ID, user.ID); !errors.Is(err, ErrAPIKeyAlreadyRevoked) {
		t.Fatalf("second revoke should fail, got %v", err)
	}
}

func TestCreateAPIKeyRejectsBlankName(t *testing.T) {
	s, _, user := setupAPIKeyServiceTest(t)
	if _, err := s.Create(user.ID, &CreateAPIKeyRequest{Name: "   "}); err == nil {
		t.Fatal("blank name should be rejected")
	}
}
