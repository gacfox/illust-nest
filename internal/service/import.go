package service

import (
	"errors"
	"fmt"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"gorm.io/gorm"
)

var (
	ErrImportItemsNotReady = errors.New("all import items must exist and be ready")
	ErrImportItemConflict  = errors.New("one or more import items were already consumed")
	ErrImportItemProtected = errors.New("processing or consumed import items cannot be deleted")
	ErrInvalidImportItems  = errors.New("item_ids must contain unique, non-zero IDs")
)

type ImportService struct {
	importRepo   *repository.ImportRepository
	workService  *WorkService
	imageService *ImageService
	importRoot   string

	processImportImage func(path, originalFilename string) (*UploadedImage, error)
}

type ImportListResult struct {
	Items   []model.ImportItem  `json:"items"`
	Batches []model.ImportBatch `json:"batches"`
}

type CreateWorkFromImportRequest struct {
	Title       string `json:"title" binding:"required,max=200"`
	Description string `json:"description"`
	Rating      int    `json:"rating" binding:"min=0,max=5"`
	IsPublic    bool   `json:"is_public"`
	TagIDs      []uint `json:"tag_ids"`
	ItemIDs     []uint `json:"item_ids" binding:"required,min=1"`
}

var importConsumeMu sync.Mutex

func NewImportService(
	importRepo *repository.ImportRepository,
	workService *WorkService,
	imageService *ImageService,
	importRoot ...string,
) *ImportService {
	root := "./data/imports"
	if len(importRoot) > 0 && strings.TrimSpace(importRoot[0]) != "" {
		root = importRoot[0]
	}
	s := &ImportService{
		importRepo:   importRepo,
		workService:  workService,
		imageService: imageService,
		importRoot:   root,
	}
	if imageService != nil {
		s.processImportImage = imageService.ProcessImportFile
	}
	return s
}

func (s *ImportService) List() (*ImportListResult, error) {
	items, err := s.importRepo.ListItems()
	if err != nil {
		return nil, err
	}
	batches, err := s.importRepo.ListBatches()
	if err != nil {
		return nil, err
	}
	return &ImportListResult{Items: items, Batches: batches}, nil
}

func (s *ImportService) Summary() (*repository.ImportSummary, error) {
	return s.importRepo.Summary()
}

func (s *ImportService) GetBatch(id uint) (*model.ImportBatch, error) {
	return s.importRepo.FindBatchByID(id)
}

func (s *ImportService) RetryBatch(id uint) (*model.ImportBatch, error) {
	retried, err := s.importRepo.RetryBatch(id)
	if err != nil {
		return nil, err
	}
	if retried > 0 {
		NotifyImportWorker()
	}
	return s.importRepo.FindBatchByID(id)
}

// ProcessNext claims and processes at most one item. Image decoding is always
// synchronous, so a single worker never decodes multiple images concurrently.
func (s *ImportService) ProcessNext() (bool, error) {
	item, err := s.importRepo.ClaimNextQueued()
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if s.processImportImage == nil {
		return true, s.failImportItem(item, errors.New("image processor is not configured"))
	}

	uploaded, processErr := s.processImportImage(item.StagingPath, item.OriginalFilename)
	if processErr != nil {
		return true, s.failImportItem(item, processErr)
	}
	if uploaded == nil {
		return true, s.failImportItem(item, errors.New("image processor returned no result"))
	}

	item.StoragePath = uploaded.StoragePath
	item.ThumbnailPath = uploaded.ThumbnailPath
	item.TranscodedPath = uploaded.TranscodedPath
	item.Width = uploaded.Width
	item.Height = uploaded.Height
	if uploaded.FileSize > 0 {
		item.FileSize = uploaded.FileSize
	}
	if err := s.importRepo.MarkItemReady(item); err != nil {
		s.deleteProcessedFiles(uploaded)
		return true, err
	}
	cleanupErr := s.removeStagingFile(item.StagingPath)
	if err := s.importRepo.RefreshBatch(item.BatchID); err != nil {
		return true, err
	}
	if cleanupErr != nil {
		return true, cleanupErr
	}
	return true, nil
}

func (s *ImportService) failImportItem(item *model.ImportItem, processErr error) error {
	if err := s.importRepo.MarkItemFailed(item.ID, processErr.Error()); err != nil {
		return err
	}
	return s.importRepo.RefreshBatch(item.BatchID)
}

func (s *ImportService) deleteProcessedFiles(uploaded *UploadedImage) {
	if s.imageService == nil || uploaded == nil || uploaded.StoragePath == "" {
		return
	}
	_ = s.imageService.DeleteImage(uploaded.StoragePath, uploaded.ThumbnailPath, uploaded.TranscodedPath)
}

func (s *ImportService) DeleteItem(id uint) error {
	item, err := s.importRepo.DeleteItem(id)
	if err != nil {
		if errors.Is(err, repository.ErrImportItemProtected) {
			return ErrImportItemProtected
		}
		return err
	}
	return s.deleteUnconsumedItemFiles([]model.ImportItem{*item})
}

func (s *ImportService) DeleteBatch(id uint) error {
	batch, err := s.importRepo.FindBatchByID(id)
	if err != nil {
		return err
	}
	items, err := s.importRepo.DeleteBatch(id)
	if err != nil {
		if errors.Is(err, repository.ErrImportItemProtected) {
			return ErrImportItemProtected
		}
		return err
	}
	if err := s.deleteUnconsumedItemFiles(items); err != nil {
		return err
	}
	return s.removeBatchDir(batch.UUID)
}

func (s *ImportService) deleteUnconsumedItemFiles(items []model.ImportItem) error {
	var firstErr error
	for i := range items {
		item := &items[i]
		if item.Status == model.ImportItemStatusConsumed {
			continue
		}
		if item.StoragePath != "" && s.imageService != nil {
			if err := s.imageService.DeleteImage(item.StoragePath, item.ThumbnailPath, item.TranscodedPath); err != nil && firstErr == nil {
				firstErr = err
			}
		}
		if err := s.removeStagingFile(item.StagingPath); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func (s *ImportService) removeStagingFile(path string) error {
	if strings.TrimSpace(path) == "" {
		return nil
	}
	rootAbs, err := filepath.Abs(s.importRoot)
	if err != nil {
		return err
	}
	pathAbs, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	rel, err := filepath.Rel(rootAbs, pathAbs)
	if err != nil {
		return err
	}
	if rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) || filepath.IsAbs(rel) {
		return errors.New("refusing to remove a file outside the import staging directory")
	}
	if err := os.Remove(pathAbs); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func (s *ImportService) removeBatchDir(uuid string) error {
	if uuid == "" || filepath.Base(uuid) != uuid || strings.ContainsAny(uuid, `/\\`) {
		return errors.New("invalid import batch storage UUID")
	}
	rootAbs, err := filepath.Abs(s.importRoot)
	if err != nil {
		return err
	}
	dir := filepath.Join(rootAbs, uuid)
	rel, err := filepath.Rel(rootAbs, dir)
	if err != nil {
		return err
	}
	if rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return errors.New("refusing to remove an invalid import staging directory")
	}
	return os.RemoveAll(dir)
}

func (s *ImportService) CreateWorkFromImport(req *CreateWorkFromImportRequest) (*WorkInfo, error) {
	if len(req.ItemIDs) == 0 {
		return nil, ErrInvalidImportItems
	}
	seenIDs := make(map[uint]struct{}, len(req.ItemIDs))
	for _, id := range req.ItemIDs {
		if id == 0 {
			return nil, ErrInvalidImportItems
		}
		if _, exists := seenIDs[id]; exists {
			return nil, ErrInvalidImportItems
		}
		seenIDs[id] = struct{}{}
	}

	// Besides the atomic conditional UPDATE below, this mutex avoids SQLite
	// writer contention turning an expected consumption conflict into a DB error.
	importConsumeMu.Lock()
	defer importConsumeMu.Unlock()

	var work model.Work
	err := s.importRepo.DB.Transaction(func(tx *gorm.DB) error {
		var items []model.ImportItem
		if err := tx.Where("id IN ?", req.ItemIDs).Find(&items).Error; err != nil {
			return err
		}
		if len(items) != len(req.ItemIDs) {
			return ErrImportItemsNotReady
		}
		itemByID := make(map[uint]*model.ImportItem, len(items))
		for i := range items {
			if items[i].Status != model.ImportItemStatusReady || items[i].ConsumedWorkID != nil {
				return ErrImportItemsNotReady
			}
			itemByID[items[i].ID] = &items[i]
		}

		work = model.Work{
			Title:       req.Title,
			Description: req.Description,
			Rating:      req.Rating,
			IsPublic:    req.IsPublic,
		}
		if req.TagIDs != nil {
			if err := tx.Where("id IN ?", req.TagIDs).Find(&work.Tags).Error; err != nil {
				return err
			}
		}
		work.Images = make([]model.WorkImage, 0, len(req.ItemIDs))
		for _, itemID := range req.ItemIDs {
			item := itemByID[itemID]
			work.Images = append(work.Images, model.WorkImage{
				StoragePath:    item.StoragePath,
				ThumbnailPath:  item.ThumbnailPath,
				TranscodedPath: item.TranscodedPath,
				ImageHash:      normalizeImageHash(item.ImageHash),
				FileSize:       item.FileSize,
				Width:          item.Width,
				Height:         item.Height,
			})
		}
		if err := s.workService.workRepo.CreateWithTx(tx, &work); err != nil {
			return err
		}

		batchIDs := make(map[uint]struct{})
		for _, itemID := range req.ItemIDs {
			result := tx.Model(&model.ImportItem{}).
				Where("id = ? AND status = ? AND consumed_work_id IS NULL", itemID, model.ImportItemStatusReady).
				Updates(map[string]interface{}{"status": model.ImportItemStatusConsumed, "consumed_work_id": work.ID})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected != 1 {
				return ErrImportItemConflict
			}
			batchIDs[itemByID[itemID].BatchID] = struct{}{}
		}
		for batchID := range batchIDs {
			if err := s.importRepo.RefreshBatchTx(tx, batchID); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.workService.GetWorkByID(work.ID)
}

func (s *ImportService) batchDirectory(uuid string) string {
	return filepath.Join(s.importRoot, uuid)
}

func importValidationError(format string, args ...interface{}) error {
	return &ImportUploadError{Message: fmt.Sprintf(format, args...)}
}

type ImportUploadError struct {
	Message string
}

func (e *ImportUploadError) Error() string {
	return e.Message
}
