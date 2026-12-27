package service

import (
	"errors"
	"fmt"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func setupImportServiceTest(t *testing.T) (*ImportService, *gorm.DB, string) {
	t.Helper()
	dsn := filepath.Join(t.TempDir(), "import-test.db")
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{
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
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := db.AutoMigrate(
		&model.Work{}, &model.WorkImage{}, &model.WorkTag{}, &model.Tag{},
		&model.ImportBatch{}, &model.ImportItem{},
	); err != nil {
		t.Fatalf("migrate database: %v", err)
	}

	importRepo := repository.NewImportRepository(db)
	workRepo := repository.NewWorkRepository(db)
	tagRepo := repository.NewTagRepository(db)
	workService := NewWorkService(workRepo, tagRepo, nil)
	root := filepath.Join(t.TempDir(), "imports")
	return NewImportService(importRepo, workService, nil, root), db, root
}

func createImportTestBatch(t *testing.T, db *gorm.DB, total int) *model.ImportBatch {
	t.Helper()
	batch := &model.ImportBatch{
		UUID: generateUUID(), Kind: model.ImportBatchKindImages,
		Status: model.ImportBatchStatusQueued, OriginalFilename: "test.png", TotalCount: total,
	}
	if err := db.Create(batch).Error; err != nil {
		t.Fatalf("create import batch: %v", err)
	}
	return batch
}

func TestImportWorkerItemAndBatchStates(t *testing.T) {
	s, db, root := setupImportServiceTest(t)
	batch := createImportTestBatch(t, db, 2)
	batchDir := filepath.Join(root, batch.UUID)
	if err := os.MkdirAll(batchDir, 0750); err != nil {
		t.Fatalf("create staging directory: %v", err)
	}
	items := []model.ImportItem{
		{BatchID: batch.ID, OriginalFilename: "good.png", Status: model.ImportItemStatusQueued, SortOrder: 0, FileSize: 3, StagingPath: filepath.Join(batchDir, "0.png")},
		{BatchID: batch.ID, OriginalFilename: "bad.png", Status: model.ImportItemStatusQueued, SortOrder: 1, FileSize: 3, StagingPath: filepath.Join(batchDir, "1.png")},
	}
	for i := range items {
		if err := os.WriteFile(items[i].StagingPath, []byte{1, 2, 3}, 0600); err != nil {
			t.Fatalf("write staged file: %v", err)
		}
	}
	if err := db.Create(&items).Error; err != nil {
		t.Fatalf("create import items: %v", err)
	}

	s.processImportImage = func(_, originalFilename string) (*UploadedImage, error) {
		if originalFilename == "bad.png" {
			return nil, errors.New("decode failed")
		}
		return &UploadedImage{
			StoragePath: "uploads/originals/good.png", ThumbnailPath: "uploads/thumbnails/good.jpg",
			TranscodedPath: "uploads/transcoded/good.jpg", Width: 640, Height: 480,
		}, nil
	}

	processed, err := s.ProcessNext()
	if err != nil || !processed {
		t.Fatalf("process ready item: processed=%v err=%v", processed, err)
	}
	var ready model.ImportItem
	if err := db.First(&ready, items[0].ID).Error; err != nil {
		t.Fatalf("load ready item: %v", err)
	}
	if ready.Status != model.ImportItemStatusReady || ready.StoragePath != "uploads/originals/good.png" || ready.Width != 640 || ready.StagingPath != "" {
		t.Fatalf("unexpected ready item: %+v", ready)
	}
	if _, err := os.Stat(items[0].StagingPath); !os.IsNotExist(err) {
		t.Fatalf("processed staging file should be removed: %v", err)
	}

	processed, err = s.ProcessNext()
	if err != nil || !processed {
		t.Fatalf("process failed item: processed=%v err=%v", processed, err)
	}
	var failed model.ImportItem
	if err := db.First(&failed, items[1].ID).Error; err != nil {
		t.Fatalf("load failed item: %v", err)
	}
	if failed.Status != model.ImportItemStatusFailed || failed.Error != "decode failed" || failed.StagingPath == "" {
		t.Fatalf("unexpected failed item: %+v", failed)
	}
	updatedBatch, err := s.GetBatch(batch.ID)
	if err != nil {
		t.Fatalf("load batch: %v", err)
	}
	if updatedBatch.Status != model.ImportBatchStatusPartial || updatedBatch.ReadyCount != 1 || updatedBatch.FailedCount != 1 || updatedBatch.CompletedAt == nil {
		t.Fatalf("unexpected partial batch: %+v", updatedBatch)
	}

	retried, err := s.RetryBatch(batch.ID)
	if err != nil {
		t.Fatalf("retry batch: %v", err)
	}
	if retried.Status != model.ImportBatchStatusQueued || retried.FailedCount != 0 || retried.CompletedAt != nil {
		t.Fatalf("unexpected retried batch: %+v", retried)
	}
	if err := db.First(&failed, failed.ID).Error; err != nil || failed.Status != model.ImportItemStatusQueued {
		t.Fatalf("failed item was not requeued: %+v err=%v", failed, err)
	}

	if err := db.Model(&model.ImportItem{}).Where("id = ?", failed.ID).Update("status", model.ImportItemStatusProcessing).Error; err != nil {
		t.Fatalf("simulate interrupted item: %v", err)
	}
	if err := db.Model(&model.ImportBatch{}).Where("id = ?", batch.ID).Update("status", model.ImportBatchStatusProcessing).Error; err != nil {
		t.Fatalf("simulate interrupted batch: %v", err)
	}
	if err := s.importRepo.RecoverProcessing(); err != nil {
		t.Fatalf("recover imports: %v", err)
	}
	if err := db.First(&failed, failed.ID).Error; err != nil || failed.Status != model.ImportItemStatusQueued {
		t.Fatalf("processing item was not recovered: %+v err=%v", failed, err)
	}
}

func TestCreateWorkFromImportIsTransactionalAndPreservesOrder(t *testing.T) {
	s, db, _ := setupImportServiceTest(t)
	batch := createImportTestBatch(t, db, 2)
	items := []model.ImportItem{
		{BatchID: batch.ID, OriginalFilename: "first.png", StoragePath: "uploads/originals/first.png", ThumbnailPath: "uploads/thumbnails/first.jpg", ImageHash: "AAAA", FileSize: 10, Width: 100, Height: 200, Status: model.ImportItemStatusReady, SortOrder: 0},
		{BatchID: batch.ID, OriginalFilename: "second.png", StoragePath: "uploads/originals/second.png", ThumbnailPath: "uploads/thumbnails/second.jpg", ImageHash: "bbbb", FileSize: 20, Width: 300, Height: 400, Status: model.ImportItemStatusReady, SortOrder: 1},
	}
	if err := db.Create(&items).Error; err != nil {
		t.Fatalf("create ready items: %v", err)
	}
	tag := &model.Tag{Name: "imported"}
	if err := db.Create(tag).Error; err != nil {
		t.Fatalf("create tag: %v", err)
	}

	work, err := s.CreateWorkFromImport(&CreateWorkFromImportRequest{
		Title: "from import", Description: "description", Rating: 5, IsPublic: true,
		TagIDs: []uint{tag.ID}, ItemIDs: []uint{items[1].ID, items[0].ID},
	})
	if err != nil {
		t.Fatalf("create work from import: %v", err)
	}
	if len(work.Images) != 2 || work.Images[0].OriginalPath != items[1].StoragePath || work.Images[1].OriginalPath != items[0].StoragePath {
		t.Fatalf("item_ids order was not preserved: %+v", work.Images)
	}
	if work.Images[0].SortOrder != 0 || work.Images[1].SortOrder != 1 || len(work.Tags) != 1 {
		t.Fatalf("unexpected work images/tags: %+v", work)
	}
	for _, item := range items {
		var consumed model.ImportItem
		if err := db.First(&consumed, item.ID).Error; err != nil {
			t.Fatalf("load consumed item: %v", err)
		}
		if consumed.Status != model.ImportItemStatusConsumed || consumed.ConsumedWorkID == nil || *consumed.ConsumedWorkID != work.ID || consumed.StoragePath != item.StoragePath {
			t.Fatalf("unexpected consumed record: %+v", consumed)
		}
	}

	if _, err := s.CreateWorkFromImport(&CreateWorkFromImportRequest{Title: "duplicate", ItemIDs: []uint{items[0].ID}}); !errors.Is(err, ErrImportItemsNotReady) {
		t.Fatalf("consumed item was reused: %v", err)
	}
	var workCount int64
	if err := db.Model(&model.Work{}).Count(&workCount).Error; err != nil || workCount != 1 {
		t.Fatalf("duplicate consumption created a work: count=%d err=%v", workCount, err)
	}
}

func TestCreateWorkFromImportRollsBackWhenAnyItemIsNotReady(t *testing.T) {
	s, db, _ := setupImportServiceTest(t)
	batch := createImportTestBatch(t, db, 2)
	items := []model.ImportItem{
		{BatchID: batch.ID, OriginalFilename: "ready.png", StoragePath: "uploads/originals/ready.png", ThumbnailPath: "uploads/thumbnails/ready.jpg", Status: model.ImportItemStatusReady},
		{BatchID: batch.ID, OriginalFilename: "failed.png", Status: model.ImportItemStatusFailed},
	}
	if err := db.Create(&items).Error; err != nil {
		t.Fatalf("create items: %v", err)
	}
	if _, err := s.CreateWorkFromImport(&CreateWorkFromImportRequest{Title: "invalid", ItemIDs: []uint{items[0].ID, items[1].ID}}); !errors.Is(err, ErrImportItemsNotReady) {
		t.Fatalf("expected readiness conflict, got %v", err)
	}
	var workCount int64
	if err := db.Model(&model.Work{}).Count(&workCount).Error; err != nil || workCount != 0 {
		t.Fatalf("transaction was not rolled back: count=%d err=%v", workCount, err)
	}
	var ready model.ImportItem
	if err := db.First(&ready, items[0].ID).Error; err != nil || ready.Status != model.ImportItemStatusReady {
		t.Fatalf("ready item changed during rollback: %+v err=%v", ready, err)
	}
}

func TestConcurrentImportConsumptionHasSingleWinner(t *testing.T) {
	s, db, _ := setupImportServiceTest(t)
	batch := createImportTestBatch(t, db, 1)
	item := &model.ImportItem{BatchID: batch.ID, OriginalFilename: "ready.png", StoragePath: "uploads/originals/ready.png", ThumbnailPath: "uploads/thumbnails/ready.jpg", Status: model.ImportItemStatusReady}
	if err := db.Create(item).Error; err != nil {
		t.Fatalf("create ready item: %v", err)
	}

	const callers = 2
	start := make(chan struct{})
	results := make(chan error, callers)
	var wait sync.WaitGroup
	for i := 0; i < callers; i++ {
		wait.Add(1)
		go func(index int) {
			defer wait.Done()
			<-start
			_, err := s.CreateWorkFromImport(&CreateWorkFromImportRequest{Title: fmt.Sprintf("work-%d", index), ItemIDs: []uint{item.ID}})
			results <- err
		}(i)
	}
	close(start)
	wait.Wait()
	close(results)

	successes := 0
	conflicts := 0
	for err := range results {
		if err == nil {
			successes++
		} else if errors.Is(err, ErrImportItemsNotReady) || errors.Is(err, ErrImportItemConflict) {
			conflicts++
		} else {
			t.Fatalf("unexpected concurrent consumption error: %v", err)
		}
	}
	if successes != 1 || conflicts != 1 {
		t.Fatalf("expected one success and one conflict, got successes=%d conflicts=%d", successes, conflicts)
	}
	var workCount int64
	if err := db.Model(&model.Work{}).Count(&workCount).Error; err != nil || workCount != 1 {
		t.Fatalf("concurrent consumption created duplicate works: count=%d err=%v", workCount, err)
	}
}

func TestDeleteBatchPreservesConsumedRecords(t *testing.T) {
	s, db, _ := setupImportServiceTest(t)
	batch := createImportTestBatch(t, db, 2)
	items := []model.ImportItem{
		{BatchID: batch.ID, OriginalFilename: "consumed.png", StoragePath: "uploads/originals/consumed.png", ThumbnailPath: "uploads/thumbnails/consumed.jpg", Status: model.ImportItemStatusReady},
		{BatchID: batch.ID, OriginalFilename: "unused.png", StoragePath: "uploads/originals/unused.png", ThumbnailPath: "uploads/thumbnails/unused.jpg", Status: model.ImportItemStatusReady},
	}
	if err := db.Create(&items).Error; err != nil {
		t.Fatalf("create ready items: %v", err)
	}
	work, err := s.CreateWorkFromImport(&CreateWorkFromImportRequest{Title: "keep", ItemIDs: []uint{items[0].ID}})
	if err != nil {
		t.Fatalf("consume item: %v", err)
	}
	if err := s.DeleteItem(items[0].ID); !errors.Is(err, ErrImportItemProtected) {
		t.Fatalf("consumed item deletion was not protected: %v", err)
	}
	if err := s.DeleteBatch(batch.ID); err != nil {
		t.Fatalf("delete batch: %v", err)
	}

	var consumed model.ImportItem
	if err := db.First(&consumed, items[0].ID).Error; err != nil {
		t.Fatalf("consumed record was deleted: %v", err)
	}
	if consumed.StoragePath != "uploads/originals/consumed.png" || consumed.ConsumedWorkID == nil || *consumed.ConsumedWorkID != work.ID {
		t.Fatalf("consumed record was altered: %+v", consumed)
	}
	var unusedCount int64
	if err := db.Model(&model.ImportItem{}).Where("id = ?", items[1].ID).Count(&unusedCount).Error; err != nil || unusedCount != 0 {
		t.Fatalf("unconsumed record was not deleted: count=%d err=%v", unusedCount, err)
	}
	preservedWork, err := s.workService.GetWorkByID(work.ID)
	if err != nil || len(preservedWork.Images) != 1 || preservedWork.Images[0].OriginalPath != consumed.StoragePath {
		t.Fatalf("formal work was changed by import cleanup: work=%+v err=%v", preservedWork, err)
	}
}
