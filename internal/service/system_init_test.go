package service

import (
	"illust-nest/internal/config"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"sync"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestConcurrentInitializationCreatesOnlyOneAdministrator(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get database: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	if err := db.AutoMigrate(&model.User{}, &model.Setting{}); err != nil {
		t.Fatalf("migrate database: %v", err)
	}

	previous := config.GlobalConfig
	t.Cleanup(func() { config.GlobalConfig = previous })
	config.GlobalConfig.JWT.Secret = "initialization-test-secret"
	config.GlobalConfig.JWT.ExpireHours = 1
	userRepo := repository.NewUserRepository(db)
	settingRepo := repository.NewSettingRepository(db)
	s := NewSystemService(settingRepo, userRepo, nil, nil, nil, NewAuthService(userRepo))

	start := make(chan struct{})
	errs := make([]error, 2)
	var wg sync.WaitGroup
	for i := range errs {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			<-start
			_, errs[index] = s.Init(&InitRequest{Username: string(rune('a' + index)), Password: "102030"})
		}(i)
	}
	close(start)
	wg.Wait()

	successes := 0
	for _, err := range errs {
		if err == nil {
			successes++
		}
	}
	if successes != 1 {
		t.Fatalf("expected exactly one successful initialization, got %d: %v", successes, errs)
	}
	var userCount int64
	if err := db.Model(&model.User{}).Count(&userCount).Error; err != nil {
		t.Fatalf("count users: %v", err)
	}
	if userCount != 1 {
		t.Fatalf("expected one administrator, got %d", userCount)
	}

	if _, err := s.Init(&InitRequest{Username: "another", Password: "102030"}); err == nil {
		t.Fatal("initialized system must reject another administrator")
	}
}
