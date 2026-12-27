package database

import (
	"fmt"
	"illust-nest/internal/config"
	"illust-nest/internal/model"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
	"gorm.io/gorm/schema"
)

func openSQLite(dsn string) (*gorm.DB, error) {
	logger := gormlogger.New(
		log.New(os.Stdout, "\r\n", log.LstdFlags),
		gormlogger.Config{
			SlowThreshold:             time.Second,
			LogLevel:                  gormlogger.Warn,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		},
	)
	return gorm.Open(sqlite.Open(dsn), &gorm.Config{
		Logger: logger,
		NamingStrategy: schema.NamingStrategy{
			SingularTable: true,
		},
	})
}

var DB *gorm.DB

func ensureSQLiteDir(dsn string) error {
	if dsn == "" {
		return nil
	}

	if strings.Contains(dsn, ":memory:") {
		return nil
	}

	path := dsn
	if after, ok := strings.CutPrefix(path, "file:"); ok {
		path = after
	}
	if idx := strings.Index(path, "?"); idx >= 0 {
		path = path[:idx]
	}
	if path == "" {
		return nil
	}

	dir := filepath.Dir(path)
	if dir == "." || dir == "" {
		return nil
	}

	return os.MkdirAll(dir, 0755)
}

func Init() error {
	var err error
	if err := ensureSQLiteDir(config.GlobalConfig.Database.Path); err != nil {
		return fmt.Errorf("failed to create database directory: %w", err)
	}
	DB, err = openSQLite(config.GlobalConfig.Database.Path)
	if err != nil {
		return fmt.Errorf("failed to connect database: %w", err)
	}

	sqlDB, err := DB.DB()
	if err != nil {
		return fmt.Errorf("failed to get database instance: %w", err)
	}

	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)

	return nil
}

func AutoMigrate() error {
	return DB.AutoMigrate(
		&model.User{},
		&model.APIKey{},
		&model.Setting{},
		&model.Tag{},
		&model.Work{},
		&model.WorkImage{},
		&model.WorkTag{},
		&model.Collection{},
		&model.CollectionWork{},
		&model.ImportBatch{},
		&model.ImportItem{},
	)
}

func InitializeDefaultData() error {
	setting := &model.Setting{Key: "initialized", Value: "false"}
	if err := DB.Where("key = ?", setting.Key).First(setting).Error; err != gorm.ErrRecordNotFound {
		if err != nil {
			return err
		}
		return ensureOptionalSettings()
	}

	transaction := DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			transaction.Rollback()
		}
	}()

	if err := transaction.FirstOrCreate(&model.Setting{Key: "initialized", Value: "false"}, model.Setting{Key: "initialized"}).Error; err != nil {
		transaction.Rollback()
		return err
	}

	if err := transaction.Create(&model.Setting{Key: "public_gallery_enabled", Value: "false"}).Error; err != nil {
		transaction.Rollback()
		return err
	}

	if err := transaction.Create(&model.Setting{Key: "api_docs_enabled", Value: "true"}).Error; err != nil {
		transaction.Rollback()
		return err
	}

	if err := transaction.Create(&model.Setting{Key: "site_title", Value: "Illust Nest"}).Error; err != nil {
		transaction.Rollback()
		return err
	}
	if err := transaction.Create(&model.Setting{Key: "imagemagick_enabled", Value: "false"}).Error; err != nil {
		transaction.Rollback()
		return err
	}
	if err := transaction.Create(&model.Setting{Key: "imagemagick_version", Value: "v7"}).Error; err != nil {
		transaction.Rollback()
		return err
	}

	systemTags := []model.Tag{
		{Name: "AI", IsSystem: true},
		{Name: "R18", IsSystem: true},
		{Name: "R18G", IsSystem: true},
	}
	for _, tag := range systemTags {
		if err := transaction.FirstOrCreate(&tag, model.Tag{Name: tag.Name}).Error; err != nil {
			transaction.Rollback()
			return err
		}
	}

	if err := transaction.Commit().Error; err != nil {
		return err
	}
	return ensureOptionalSettings()
}

func ensureOptionalSettings() error {
	defaults := []model.Setting{
		{Key: "public_gallery_enabled", Value: "false"},
		{Key: "api_docs_enabled", Value: "true"},
		{Key: "site_title", Value: "Illust Nest"},
		{Key: "imagemagick_enabled", Value: "false"},
		{Key: "imagemagick_version", Value: "v7"},
	}
	for _, item := range defaults {
		if err := DB.Where("key = ?", item.Key).FirstOrCreate(&model.Setting{
			Key:   item.Key,
			Value: item.Value,
		}).Error; err != nil {
			return err
		}
	}
	return nil
}
