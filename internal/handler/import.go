package handler

import (
	"errors"
	"illust-nest/internal/service"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ImportHandler struct {
	importService *service.ImportService
}

func NewImportHandler(importService *service.ImportService) *ImportHandler {
	return &ImportHandler{importService: importService}
}

func (h *ImportHandler) Upload(c *gin.Context) {
	batch, err := h.importService.UploadMultipart(c.Request)
	if err != nil {
		var uploadErr *service.ImportUploadError
		if errors.As(err, &uploadErr) {
			BadRequest(c, uploadErr.Error())
		} else {
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}
	c.JSON(http.StatusAccepted, Response{Code: 0, Message: "success", Data: batch})
}

func (h *ImportHandler) List(c *gin.Context) {
	result, err := h.importService.List()
	if err != nil {
		InternalError(c)
		return
	}
	Success(c, result)
}

func (h *ImportHandler) Summary(c *gin.Context) {
	result, err := h.importService.Summary()
	if err != nil {
		InternalError(c)
		return
	}
	Success(c, result)
}

func (h *ImportHandler) Get(c *gin.Context) {
	id, ok := parseImportID(c, "id")
	if !ok {
		return
	}
	batch, err := h.importService.GetBatch(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			NotFound(c)
		} else {
			InternalError(c)
		}
		return
	}
	Success(c, batch)
}

func (h *ImportHandler) Retry(c *gin.Context) {
	id, ok := parseImportID(c, "id")
	if !ok {
		return
	}
	batch, err := h.importService.RetryBatch(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			NotFound(c)
		} else {
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}
	Success(c, batch)
}

func (h *ImportHandler) Delete(c *gin.Context) {
	id, ok := parseImportID(c, "id")
	if !ok {
		return
	}
	if err := h.importService.DeleteBatch(id); err != nil {
		switch {
		case errors.Is(err, gorm.ErrRecordNotFound):
			NotFound(c)
		case errors.Is(err, service.ErrImportItemProtected):
			Conflict(c, err.Error())
		default:
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}
	Success(c, nil)
}

func (h *ImportHandler) DeleteItem(c *gin.Context) {
	id, ok := parseImportID(c, "itemId")
	if !ok {
		return
	}
	if err := h.importService.DeleteItem(id); err != nil {
		switch {
		case errors.Is(err, gorm.ErrRecordNotFound):
			NotFound(c)
		case errors.Is(err, service.ErrImportItemProtected):
			Conflict(c, err.Error())
		default:
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}
	Success(c, nil)
}

func (h *ImportHandler) CreateWork(c *gin.Context) {
	var req service.CreateWorkFromImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}
	work, err := h.importService.CreateWorkFromImport(&req)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidImportItems):
			BadRequest(c, err.Error())
		case errors.Is(err, service.ErrImportItemsNotReady), errors.Is(err, service.ErrImportItemConflict):
			Conflict(c, err.Error())
		default:
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}
	Success(c, work)
}

func parseImportID(c *gin.Context, parameter string) (uint, bool) {
	id, err := strconv.ParseUint(c.Param(parameter), 10, 32)
	if err != nil || id == 0 {
		BadRequest(c, "invalid import id")
		return 0, false
	}
	return uint(id), true
}
