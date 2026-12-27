package model

import "time"

const (
	ImportBatchKindImages = "images"
	ImportBatchKindZIP    = "zip"

	ImportBatchStatusQueued     = "queued"
	ImportBatchStatusProcessing = "processing"
	ImportBatchStatusCompleted  = "completed"
	ImportBatchStatusPartial    = "partial"
	ImportBatchStatusFailed     = "failed"

	ImportItemStatusQueued     = "queued"
	ImportItemStatusProcessing = "processing"
	ImportItemStatusReady      = "ready"
	ImportItemStatusFailed     = "failed"
	ImportItemStatusConsumed   = "consumed"
)

type ImportBatch struct {
	ID               uint       `gorm:"primaryKey" json:"id"`
	UUID             string     `gorm:"type:varchar(36);index" json:"-"`
	Kind             string     `gorm:"type:varchar(16);not null" json:"kind"`
	Status           string     `gorm:"type:varchar(16);not null;index" json:"status"`
	OriginalFilename string     `gorm:"type:varchar(255);not null" json:"original_filename"`
	TotalCount       int        `gorm:"not null;default:0" json:"total_count"`
	ReadyCount       int        `gorm:"not null;default:0" json:"ready_count"`
	FailedCount      int        `gorm:"not null;default:0" json:"failed_count"`
	Error            string     `gorm:"type:text" json:"error,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
	CompletedAt      *time.Time `json:"completed_at,omitempty"`
}

type ImportItem struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	BatchID          uint      `gorm:"not null;index" json:"batch_id"`
	OriginalFilename string    `gorm:"type:varchar(255);not null" json:"original_filename"`
	StoragePath      string    `gorm:"type:varchar(255)" json:"storage_path"`
	ThumbnailPath    string    `gorm:"type:varchar(255)" json:"thumbnail_path"`
	TranscodedPath   string    `gorm:"type:varchar(255)" json:"transcoded_path,omitempty"`
	ImageHash        string    `gorm:"type:varchar(64);index" json:"image_hash"`
	FileSize         int64     `gorm:"not null;default:0" json:"file_size"`
	Width            int       `gorm:"not null;default:0" json:"width"`
	Height           int       `gorm:"not null;default:0" json:"height"`
	Status           string    `gorm:"type:varchar(16);not null;index" json:"status"`
	Error            string    `gorm:"type:text" json:"error,omitempty"`
	SortOrder        int       `gorm:"not null;default:0" json:"sort_order"`
	ConsumedWorkID   *uint     `gorm:"index" json:"consumed_work_id,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`

	// StagingPath is a local, temporary source file. It is never exposed by the API.
	StagingPath string `gorm:"type:text" json:"-"`
}
