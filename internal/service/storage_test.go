package service

import (
	"illust-nest/internal/config"
	"testing"
)

func TestStorageInitializesOnlyEnabledProviders(t *testing.T) {
	previous := config.GlobalConfig
	t.Cleanup(func() { config.GlobalConfig = previous })
	config.GlobalConfig.Storage = config.StorageConfig{
		Main: "mylocal",
		Providers: []config.StorageProviderItem{
			{Name: "mylocal", Type: "local", UploadBaseDir: t.TempDir()},
			{Name: "minio", Type: "s3"},
			{Name: "mywebdav", Type: "webdav"},
		},
	}

	provider, err := newStorageProviderFromConfig()
	if err != nil {
		t.Fatalf("unused invalid providers must not fail initialization: %v", err)
	}
	if _, ok := provider.(*localStorageProvider); !ok {
		t.Fatalf("expected local provider, got %T", provider)
	}
}

func TestEnabledInvalidBackupStillFails(t *testing.T) {
	previous := config.GlobalConfig
	t.Cleanup(func() { config.GlobalConfig = previous })
	config.GlobalConfig.Storage = config.StorageConfig{
		Main:   "mylocal",
		Backup: "minio",
		Providers: []config.StorageProviderItem{
			{Name: "mylocal", Type: "local", UploadBaseDir: t.TempDir()},
			{Name: "minio", Type: "s3"},
		},
	}
	if _, err := newStorageProviderFromConfig(); err == nil {
		t.Fatal("enabled invalid backup should fail initialization")
	}
}
