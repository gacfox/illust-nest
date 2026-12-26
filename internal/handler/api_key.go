package handler

import (
	"errors"
	"illust-nest/internal/service"
	"strconv"

	"github.com/gin-gonic/gin"
)

type APIKeyHandler struct {
	apiKeyService *service.APIKeyService
}

func NewAPIKeyHandler(apiKeyService *service.APIKeyService) *APIKeyHandler {
	return &APIKeyHandler{apiKeyService: apiKeyService}
}

func (h *APIKeyHandler) List(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		Unauthorized(c)
		return
	}

	items, err := h.apiKeyService.List(userID.(uint))
	if err != nil {
		InternalError(c)
		return
	}
	Success(c, gin.H{"items": items})
}

func (h *APIKeyHandler) Create(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		Unauthorized(c)
		return
	}

	var req service.CreateAPIKeyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	apiKey, err := h.apiKeyService.Create(userID.(uint), &req)
	if err != nil {
		var validationErr *service.ValidationError
		if errors.As(err, &validationErr) {
			Error(c, validationErr.Code, validationErr.Message)
		} else {
			InternalError(c)
		}
		return
	}
	Success(c, apiKey)
}

func (h *APIKeyHandler) Revoke(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		Unauthorized(c)
		return
	}

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		BadRequest(c, "invalid api key id")
		return
	}

	if err := h.apiKeyService.Revoke(uint(id), userID.(uint)); err != nil {
		switch {
		case errors.Is(err, service.ErrAPIKeyNotFound):
			NotFound(c)
		case errors.Is(err, service.ErrAPIKeyAlreadyRevoked):
			BadRequest(c, err.Error())
		default:
			InternalError(c)
		}
		return
	}
	Success(c, nil)
}
