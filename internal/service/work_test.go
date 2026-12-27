package service

import (
	"errors"
	"fmt"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"io"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func setupWorkServiceTest(t *testing.T) (*WorkService, *gorm.DB) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		NamingStrategy: schema.NamingStrategy{SingularTable: true},
	})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get database: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	if err := db.AutoMigrate(&model.Work{}, &model.WorkImage{}, &model.WorkTag{}, &model.Tag{}); err != nil {
		t.Fatalf("migrate database: %v", err)
	}
	workRepo := repository.NewWorkRepository(db)
	tagRepo := repository.NewTagRepository(db)
	return NewWorkService(workRepo, tagRepo, nil), db
}

func TestUpdateWorkPreservesOmittedFields(t *testing.T) {
	s, db := setupWorkServiceTest(t)
	work := &model.Work{Title: "old", Rating: 4}
	if err := db.Create(work).Error; err != nil {
		t.Fatalf("create work: %v", err)
	}
	tag := &model.Tag{Name: "keep"}
	if err := db.Create(tag).Error; err != nil {
		t.Fatalf("create tag: %v", err)
	}
	if err := db.Create(&model.WorkTag{WorkID: work.ID, TagID: tag.ID}).Error; err != nil {
		t.Fatalf("attach tag: %v", err)
	}

	updated, err := s.UpdateWork(work.ID, &UpdateWorkRequest{Title: "new title"})
	if err != nil {
		t.Fatalf("partial update: %v", err)
	}
	if updated.Rating != 4 || len(updated.Tags) != 1 {
		t.Fatalf("omitted rating/tags were changed: %+v", updated)
	}

	zero := 0
	updated, err = s.UpdateWork(work.ID, &UpdateWorkRequest{Rating: &zero, TagIDs: []uint{}})
	if err != nil {
		t.Fatalf("explicit update: %v", err)
	}
	if updated.Rating != 0 || len(updated.Tags) != 0 {
		t.Fatalf("explicit zero/empty values were not applied: %+v", updated)
	}
}

func TestAddImagesContinuesSortOrderAndChecksWork(t *testing.T) {
	s, db := setupWorkServiceTest(t)
	work := &model.Work{Title: "work"}
	if err := db.Create(work).Error; err != nil {
		t.Fatalf("create work: %v", err)
	}
	for i := 0; i < 2; i++ {
		image := &model.WorkImage{
			WorkID: work.ID, StoragePath: fmt.Sprintf("original-%d", i),
			ThumbnailPath: fmt.Sprintf("thumb-%d", i), SortOrder: i,
		}
		if err := db.Create(image).Error; err != nil {
			t.Fatalf("create existing image: %v", err)
		}
	}

	uploaded := []*UploadedImage{
		{StoragePath: "original-2", ThumbnailPath: "thumb-2"},
		{StoragePath: "original-3", ThumbnailPath: "thumb-3"},
	}
	images, err := s.AddImages(work.ID, uploaded)
	if err != nil {
		t.Fatalf("add images: %v", err)
	}
	if len(images) != 2 || images[0].SortOrder != 2 || images[1].SortOrder != 3 {
		t.Fatalf("unexpected sort orders: %+v", images)
	}
	if _, err := s.AddImages(999999, uploaded); !errors.Is(err, ErrWorkNotFound) {
		t.Fatalf("missing work should return ErrWorkNotFound, got %v", err)
	}
}

func TestIsNoEXIFDecodeError(t *testing.T) {
	if !isNoEXIFDecodeError(io.EOF) {
		t.Fatal("JPEG without EXIF segments should return empty metadata")
	}
	if isNoEXIFDecodeError(errors.New("storage read failed")) {
		t.Fatal("unrelated decoding failures must remain errors")
	}
}
