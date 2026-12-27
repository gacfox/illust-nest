package repository

import (
	"errors"
	"illust-nest/internal/model"
	"time"

	"gorm.io/gorm"
)

var ErrImportItemProtected = errors.New("import item is processing or consumed")

type ImportRepository struct {
	DB *gorm.DB
}

type ImportSummary struct {
	ReadyCount      int64 `json:"ready_count"`
	FailedCount     int64 `json:"failed_count"`
	ProcessingCount int64 `json:"processing_count"`
}

func NewImportRepository(db *gorm.DB) *ImportRepository {
	return &ImportRepository{DB: db}
}

func (r *ImportRepository) CreateBatch(batch *model.ImportBatch, items []model.ImportItem) error {
	return r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(batch).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].BatchID = batch.ID
		}
		if len(items) > 0 {
			if err := tx.Create(&items).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *ImportRepository) FindBatchByID(id uint) (*model.ImportBatch, error) {
	var batch model.ImportBatch
	if err := r.DB.First(&batch, id).Error; err != nil {
		return nil, err
	}
	return &batch, nil
}

func (r *ImportRepository) FindItemByID(id uint) (*model.ImportItem, error) {
	var item model.ImportItem
	if err := r.DB.First(&item, id).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *ImportRepository) ListItems() ([]model.ImportItem, error) {
	items := make([]model.ImportItem, 0)
	err := r.DB.Order("created_at DESC, id DESC").Find(&items).Error
	return items, err
}

func (r *ImportRepository) ListBatches() ([]model.ImportBatch, error) {
	batches := make([]model.ImportBatch, 0)
	err := r.DB.Order("created_at DESC, id DESC").Find(&batches).Error
	return batches, err
}

func (r *ImportRepository) Summary() (*ImportSummary, error) {
	summary := &ImportSummary{}
	if err := r.DB.Model(&model.ImportItem{}).Where("status = ?", model.ImportItemStatusReady).Count(&summary.ReadyCount).Error; err != nil {
		return nil, err
	}
	if err := r.DB.Model(&model.ImportItem{}).Where("status = ?", model.ImportItemStatusFailed).Count(&summary.FailedCount).Error; err != nil {
		return nil, err
	}
	if err := r.DB.Model(&model.ImportItem{}).Where("status IN ?", []string{model.ImportItemStatusQueued, model.ImportItemStatusProcessing}).Count(&summary.ProcessingCount).Error; err != nil {
		return nil, err
	}
	return summary, nil
}

func (r *ImportRepository) RecoverProcessing() error {
	return r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.ImportItem{}).
			Where("status = ?", model.ImportItemStatusProcessing).
			Update("status", model.ImportItemStatusQueued).Error; err != nil {
			return err
		}
		return tx.Model(&model.ImportBatch{}).
			Where("status = ?", model.ImportBatchStatusProcessing).
			Updates(map[string]interface{}{"status": model.ImportBatchStatusQueued, "completed_at": nil}).Error
	})
}

func (r *ImportRepository) ClaimNextQueued() (*model.ImportItem, error) {
	var item model.ImportItem
	err := r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("status = ?", model.ImportItemStatusQueued).Order("id ASC").First(&item).Error; err != nil {
			return err
		}
		result := tx.Model(&model.ImportItem{}).
			Where("id = ? AND status = ?", item.ID, model.ImportItemStatusQueued).
			Update("status", model.ImportItemStatusProcessing)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return gorm.ErrRecordNotFound
		}
		if err := tx.Model(&model.ImportBatch{}).Where("id = ?", item.BatchID).Updates(map[string]interface{}{
			"status":       model.ImportBatchStatusProcessing,
			"completed_at": nil,
		}).Error; err != nil {
			return err
		}
		item.Status = model.ImportItemStatusProcessing
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *ImportRepository) MarkItemReady(item *model.ImportItem) error {
	result := r.DB.Model(&model.ImportItem{}).Where("id = ? AND status = ?", item.ID, model.ImportItemStatusProcessing).Updates(map[string]interface{}{
		"storage_path":    item.StoragePath,
		"thumbnail_path":  item.ThumbnailPath,
		"transcoded_path": item.TranscodedPath,
		"width":           item.Width,
		"height":          item.Height,
		"status":          model.ImportItemStatusReady,
		"error":           "",
		"staging_path":    "",
	})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *ImportRepository) MarkItemFailed(itemID uint, message string) error {
	result := r.DB.Model(&model.ImportItem{}).Where("id = ? AND status = ?", itemID, model.ImportItemStatusProcessing).Updates(map[string]interface{}{
		"status": model.ImportItemStatusFailed,
		"error":  message,
	})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

type importStatusCount struct {
	Status string
	Count  int
}

func refreshImportBatch(tx *gorm.DB, batchID uint) error {
	var batch model.ImportBatch
	if err := tx.First(&batch, batchID).Error; err != nil {
		return err
	}
	var counts []importStatusCount
	if err := tx.Model(&model.ImportItem{}).
		Select("status, COUNT(*) AS count").
		Where("batch_id = ?", batchID).
		Group("status").Scan(&counts).Error; err != nil {
		return err
	}

	byStatus := make(map[string]int, len(counts))
	for _, count := range counts {
		byStatus[count.Status] = count.Count
	}
	ready := byStatus[model.ImportItemStatusReady]
	failed := byStatus[model.ImportItemStatusFailed]
	consumed := byStatus[model.ImportItemStatusConsumed]
	pending := byStatus[model.ImportItemStatusQueued] + byStatus[model.ImportItemStatusProcessing]

	status := model.ImportBatchStatusCompleted
	var completedAt *time.Time
	if pending > 0 {
		status = model.ImportBatchStatusQueued
		if byStatus[model.ImportItemStatusProcessing] > 0 || batch.Status == model.ImportBatchStatusProcessing {
			status = model.ImportBatchStatusProcessing
		}
	} else if failed > 0 && ready+consumed == 0 {
		status = model.ImportBatchStatusFailed
		now := time.Now()
		completedAt = &now
	} else if failed > 0 {
		status = model.ImportBatchStatusPartial
		now := time.Now()
		completedAt = &now
	} else {
		now := time.Now()
		completedAt = &now
	}
	if batch.CompletedAt != nil && batch.Status == status && pending == 0 {
		completedAt = batch.CompletedAt
	}

	return tx.Model(&model.ImportBatch{}).Where("id = ?", batchID).Updates(map[string]interface{}{
		"status":       status,
		"ready_count":  ready,
		"failed_count": failed,
		"completed_at": completedAt,
	}).Error
}

func (r *ImportRepository) RefreshBatch(batchID uint) error {
	return refreshImportBatch(r.DB, batchID)
}

func (r *ImportRepository) RefreshBatchTx(tx *gorm.DB, batchID uint) error {
	return refreshImportBatch(tx, batchID)
}

func (r *ImportRepository) RetryBatch(batchID uint) (int64, error) {
	var retried int64
	err := r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.First(&model.ImportBatch{}, batchID).Error; err != nil {
			return err
		}
		result := tx.Model(&model.ImportItem{}).
			Where("batch_id = ? AND status = ?", batchID, model.ImportItemStatusFailed).
			Updates(map[string]interface{}{"status": model.ImportItemStatusQueued, "error": ""})
		if result.Error != nil {
			return result.Error
		}
		retried = result.RowsAffected
		if retried > 0 {
			if err := tx.Model(&model.ImportBatch{}).Where("id = ?", batchID).Updates(map[string]interface{}{
				"status":       model.ImportBatchStatusQueued,
				"error":        "",
				"completed_at": nil,
			}).Error; err != nil {
				return err
			}
		}
		return refreshImportBatch(tx, batchID)
	})
	return retried, err
}

func (r *ImportRepository) DeleteItem(itemID uint) (*model.ImportItem, error) {
	var item model.ImportItem
	err := r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.First(&item, itemID).Error; err != nil {
			return err
		}
		if item.Status == model.ImportItemStatusConsumed || item.Status == model.ImportItemStatusProcessing {
			return ErrImportItemProtected
		}
		result := tx.Where("id = ? AND status NOT IN ?", itemID, []string{model.ImportItemStatusConsumed, model.ImportItemStatusProcessing}).Delete(&model.ImportItem{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return ErrImportItemProtected
		}
		return refreshImportBatch(tx, item.BatchID)
	})
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// DeleteBatch deletes only unconsumed, non-processing items. If consumed records
// remain, their batch is retained so those records keep a valid parent.
func (r *ImportRepository) DeleteBatch(batchID uint) ([]model.ImportItem, error) {
	items := make([]model.ImportItem, 0)
	err := r.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.First(&model.ImportBatch{}, batchID).Error; err != nil {
			return err
		}
		if err := tx.Where("batch_id = ? AND status NOT IN ?", batchID, []string{model.ImportItemStatusConsumed, model.ImportItemStatusProcessing}).
			Order("id ASC").Find(&items).Error; err != nil {
			return err
		}
		result := tx.Where("batch_id = ? AND status NOT IN ?", batchID, []string{model.ImportItemStatusConsumed, model.ImportItemStatusProcessing}).Delete(&model.ImportItem{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != int64(len(items)) {
			return ErrImportItemProtected
		}

		var processingCount int64
		if err := tx.Model(&model.ImportItem{}).Where("batch_id = ? AND status = ?", batchID, model.ImportItemStatusProcessing).Count(&processingCount).Error; err != nil {
			return err
		}
		if processingCount > 0 {
			return ErrImportItemProtected
		}
		var remainingCount int64
		if err := tx.Model(&model.ImportItem{}).Where("batch_id = ?", batchID).Count(&remainingCount).Error; err != nil {
			return err
		}
		if remainingCount == 0 {
			return tx.Delete(&model.ImportBatch{}, batchID).Error
		}
		return refreshImportBatch(tx, batchID)
	})
	if err != nil {
		return nil, err
	}
	return items, nil
}
