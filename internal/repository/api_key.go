package repository

import (
	"errors"
	"illust-nest/internal/model"
	"time"

	"gorm.io/gorm"
)

var ErrAPIKeyNotFound = errors.New("api key not found")

type APIKeyRepository struct {
	DB *gorm.DB
}

func NewAPIKeyRepository(db *gorm.DB) *APIKeyRepository {
	return &APIKeyRepository{DB: db}
}

func (r *APIKeyRepository) Create(apiKey *model.APIKey) error {
	return r.DB.Create(apiKey).Error
}

func (r *APIKeyRepository) FindByIDAndUserID(id, userID uint) (*model.APIKey, error) {
	var apiKey model.APIKey
	err := r.DB.Where("id = ? AND user_id = ?", id, userID).First(&apiKey).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrAPIKeyNotFound
		}
		return nil, err
	}
	return &apiKey, nil
}

func (r *APIKeyRepository) FindActiveByHash(keyHash string) (*model.APIKey, error) {
	var apiKey model.APIKey
	err := r.DB.Where("key_hash = ? AND revoked_at IS NULL", keyHash).First(&apiKey).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrAPIKeyNotFound
		}
		return nil, err
	}
	return &apiKey, nil
}

func (r *APIKeyRepository) FindAllByUserID(userID uint) ([]model.APIKey, error) {
	var apiKeys []model.APIKey
	err := r.DB.Where("user_id = ?", userID).Order("created_at DESC, id DESC").Find(&apiKeys).Error
	return apiKeys, err
}

func (r *APIKeyRepository) UpdateLastUsed(id uint, usedAt time.Time) error {
	return r.DB.Model(&model.APIKey{}).Where("id = ?", id).Update("last_used_at", usedAt).Error
}

func (r *APIKeyRepository) Revoke(id, userID uint, revokedAt time.Time) error {
	return r.DB.Model(&model.APIKey{}).
		Where("id = ? AND user_id = ? AND revoked_at IS NULL", id, userID).
		Update("revoked_at", revokedAt).Error
}
