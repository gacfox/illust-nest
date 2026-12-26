package service

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"illust-nest/internal/middleware"
	"illust-nest/internal/model"
	"illust-nest/internal/repository"
	"strings"
	"time"
)

var (
	ErrAPIKeyNotFound       = errors.New("api key not found")
	ErrAPIKeyAlreadyRevoked = errors.New("api key already revoked")
	ErrInvalidAPIKey        = errors.New("invalid or revoked api key")
)

type CreateAPIKeyRequest struct {
	Name string `json:"name" binding:"required,max=100"`
}

type APIKeyInfo struct {
	ID         uint       `json:"id"`
	Name       string     `json:"name"`
	KeyPrefix  string     `json:"key_prefix"`
	Status     string     `json:"status"`
	CreatedAt  time.Time  `json:"created_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
	RevokedAt  *time.Time `json:"revoked_at,omitempty"`
}

type CreateAPIKeyResponse struct {
	APIKeyInfo
	Key string `json:"key"`
}

type APIKeyService struct {
	apiKeyRepo *repository.APIKeyRepository
	userRepo   *repository.UserRepository
	now        func() time.Time
}

func NewAPIKeyService(apiKeyRepo *repository.APIKeyRepository, userRepo *repository.UserRepository) *APIKeyService {
	return &APIKeyService{apiKeyRepo: apiKeyRepo, userRepo: userRepo, now: time.Now}
}

func (s *APIKeyService) Create(userID uint, req *CreateAPIKeyRequest) (*CreateAPIKeyResponse, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, &ValidationError{Code: 1001, Message: "api key name is required"}
	}

	rawKey, err := generateAPIKey()
	if err != nil {
		return nil, err
	}

	apiKey := &model.APIKey{
		UserID:    userID,
		Name:      name,
		KeyHash:   hashAPIKey(rawKey),
		KeyPrefix: rawKey[:12],
	}
	if err := s.apiKeyRepo.Create(apiKey); err != nil {
		return nil, err
	}

	return &CreateAPIKeyResponse{
		APIKeyInfo: toAPIKeyInfo(apiKey),
		Key:        rawKey,
	}, nil
}

func (s *APIKeyService) List(userID uint) ([]APIKeyInfo, error) {
	apiKeys, err := s.apiKeyRepo.FindAllByUserID(userID)
	if err != nil {
		return nil, err
	}

	items := make([]APIKeyInfo, 0, len(apiKeys))
	for i := range apiKeys {
		items = append(items, toAPIKeyInfo(&apiKeys[i]))
	}
	return items, nil
}

func (s *APIKeyService) Revoke(id, userID uint) error {
	apiKey, err := s.apiKeyRepo.FindByIDAndUserID(id, userID)
	if err != nil {
		if errors.Is(err, repository.ErrAPIKeyNotFound) {
			return ErrAPIKeyNotFound
		}
		return err
	}
	if apiKey.RevokedAt != nil {
		return ErrAPIKeyAlreadyRevoked
	}
	return s.apiKeyRepo.Revoke(id, userID, s.now())
}

func (s *APIKeyService) AuthenticateAPIKey(rawKey string) (*middleware.APIKeyIdentity, error) {
	apiKey, err := s.apiKeyRepo.FindActiveByHash(hashAPIKey(rawKey))
	if err != nil {
		return nil, ErrInvalidAPIKey
	}

	user, err := s.userRepo.FindByID(apiKey.UserID)
	if err != nil {
		return nil, ErrInvalidAPIKey
	}

	now := s.now()
	if apiKey.LastUsedAt == nil || now.Sub(*apiKey.LastUsedAt) >= time.Minute {
		_ = s.apiKeyRepo.UpdateLastUsed(apiKey.ID, now)
	}

	return &middleware.APIKeyIdentity{
		UserID:   user.ID,
		Username: user.Username,
		APIKeyID: apiKey.ID,
	}, nil
}

func generateAPIKey() (string, error) {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", err
	}
	return middleware.APIKeyTokenPrefix + base64.RawURLEncoding.EncodeToString(secret), nil
}

func hashAPIKey(rawKey string) string {
	sum := sha256.Sum256([]byte(rawKey))
	return hex.EncodeToString(sum[:])
}

func toAPIKeyInfo(apiKey *model.APIKey) APIKeyInfo {
	status := "active"
	if apiKey.RevokedAt != nil {
		status = "revoked"
	}
	return APIKeyInfo{
		ID:         apiKey.ID,
		Name:       apiKey.Name,
		KeyPrefix:  apiKey.KeyPrefix,
		Status:     status,
		CreatedAt:  apiKey.CreatedAt,
		LastUsedAt: apiKey.LastUsedAt,
		RevokedAt:  apiKey.RevokedAt,
	}
}
