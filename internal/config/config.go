package config

import (
	"fmt"
	"os"
	"strings"

	"gopkg.in/yaml.v3"
)

type Config struct {
	Server   ServerConfig   `yaml:"server"`
	Database DatabaseConfig `yaml:"database"`
	JWT      JWTConfig      `yaml:"jwt"`
	Storage  StorageConfig  `yaml:"storage"`
}

type ServerConfig struct {
	Port int    `yaml:"port"`
	Mode string `yaml:"mode"`
}

type DatabaseConfig struct {
	Driver string `yaml:"driver"`
	Path   string `yaml:"path"`
}

type JWTConfig struct {
	Secret      string `yaml:"secret"`
	ExpireHours int    `yaml:"expire_hours"`
}

type StorageConfig struct {
	Main       string                `yaml:"main"`
	Backup     string                `yaml:"backup"`
	BackupMode string                `yaml:"backup_mode"`
	Providers  []StorageProviderItem `yaml:"providers"`
}

type StorageProviderItem struct {
	Name string `yaml:"name"`
	Type string `yaml:"type"`

	UploadBaseDir string `yaml:"upload_base_dir"`

	Endpoint        string `yaml:"endpoint"`
	Region          string `yaml:"region"`
	Bucket          string `yaml:"bucket"`
	AccessKeyID     string `yaml:"access_key_id"`
	SecretAccessKey string `yaml:"secret_access_key"`
	UseSSL          bool   `yaml:"use_ssl"`
	ForcePathStyle  bool   `yaml:"force_path_style"`
	Prefix          string `yaml:"prefix"`

	WebDAVEndpoint string `yaml:"webdav_endpoint"`
	WebDAVUsername string `yaml:"webdav_username"`
	WebDAVPassword string `yaml:"webdav_password"`
	WebDAVPrefix   string `yaml:"webdav_prefix"`
}

var GlobalConfig Config

const defaultProductionJWTSecret = "CHANGE_THIS_TO_A_SECURE_RANDOM_STRING_IN_PRODUCTION"

func Load(configPath string) error {
	data, err := os.ReadFile(configPath)
	if err != nil {
		return fmt.Errorf("failed to read config file: %w", err)
	}

	if err := yaml.Unmarshal(data, &GlobalConfig); err != nil {
		return fmt.Errorf("failed to parse config file: %w", err)
	}
	if GlobalConfig.Server.Mode == "release" || os.Getenv("GIN_MODE") == "release" {
		secret := strings.TrimSpace(GlobalConfig.JWT.Secret)
		if secret == "" || secret == defaultProductionJWTSecret || len(secret) < 32 {
			return fmt.Errorf("jwt.secret must be changed to a secure random value of at least 32 bytes in production")
		}
	}
	if len(GlobalConfig.Storage.Providers) == 0 {
		GlobalConfig.Storage.Providers = []StorageProviderItem{
			{
				Name:          "local",
				Type:          "local",
				UploadBaseDir: "./data/uploads",
			},
		}
	}
	if GlobalConfig.Storage.Main == "" {
		GlobalConfig.Storage.Main = "local"
	}
	if GlobalConfig.Storage.BackupMode == "" {
		GlobalConfig.Storage.BackupMode = "write_only"
	}
	for i := range GlobalConfig.Storage.Providers {
		provider := &GlobalConfig.Storage.Providers[i]
		if provider.Type == "local" && provider.UploadBaseDir == "" {
			provider.UploadBaseDir = "./data/uploads"
		}
		if provider.Type == "s3" && provider.Region == "" {
			provider.Region = "us-east-1"
		}
	}
	if GlobalConfig.Storage.BackupMode != "write_only" && GlobalConfig.Storage.BackupMode != "mirror" {
		return fmt.Errorf("invalid storage.backup_mode: %s (allowed: write_only, mirror)", GlobalConfig.Storage.BackupMode)
	}

	return nil
}
