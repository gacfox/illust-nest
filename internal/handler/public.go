package handler

import (
	"context"
	"errors"
	"illust-nest/internal/service"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

type PublicHandler struct {
	workService *service.WorkService
	tagService  *service.TagService
}

func NewPublicHandler(workService *service.WorkService, tagService *service.TagService) *PublicHandler {
	return &PublicHandler{
		workService: workService,
		tagService:  tagService,
	}
}

func (h *PublicHandler) ListWorks(c *gin.Context) {
	page := 1
	if p := c.Query("page"); p != "" {
		if val, err := strconv.Atoi(p); err == nil && val > 0 {
			page = val
		}
	}

	pageSize := 20
	if ps := c.Query("page_size"); ps != "" {
		if val, err := strconv.Atoi(ps); err == nil && val > 0 && val <= 100 {
			pageSize = val
		}
	}

	ratingMin := -1
	if r := c.Query("rating_min"); r != "" {
		if val, err := strconv.Atoi(r); err == nil {
			ratingMin = val
		}
	}

	ratingMax := -1
	if r := c.Query("rating_max"); r != "" {
		if val, err := strconv.Atoi(r); err == nil {
			ratingMax = val
		}
	}

	var includeTagIDs []uint
	if t := c.Query("include_tag_ids"); t != "" {
		ids, err := h.workService.ParseTagIDs(t)
		if err == nil {
			includeTagIDs = ids
		}
	}

	var excludeTagIDs []uint
	if t := c.Query("exclude_tag_ids"); t != "" {
		ids, err := h.workService.ParseTagIDs(t)
		if err == nil {
			excludeTagIDs = ids
		}
	}

	params := &service.WorkListParams{
		Page:          page,
		PageSize:      pageSize,
		Keyword:       c.Query("keyword"),
		IncludeTagIDs: includeTagIDs,
		ExcludeTagIDs: excludeTagIDs,
		RatingMin:     ratingMin,
		RatingMax:     ratingMax,
		SortBy:        c.DefaultQuery("sort_by", "created_at"),
		SortOrder:     c.DefaultQuery("sort_order", "desc"),
	}

	result, err := h.workService.GetPublicWorks(params)
	if err != nil {
		InternalError(c)
		return
	}

	Success(c, result)
}

func (h *PublicHandler) ListTags(c *gin.Context) {
	keyword := c.Query("keyword")
	includeCount := c.DefaultQuery("include_count", "false") == "true"

	tags, err := h.tagService.GetTags(keyword, includeCount)
	if err != nil {
		InternalError(c)
		return
	}

	Success(c, gin.H{"items": tags})
}

func (h *PublicHandler) GetWork(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	work, err := h.workService.GetPublicWorkByID(uint(id))
	if err != nil {
		NotFound(c)
		return
	}

	Success(c, work)
}

func (h *PublicHandler) GetImageEXIF(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}
	workID := uint(id)

	imageIDParam := c.Param("imageId")
	imageID, err := strconv.ParseUint(imageIDParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid image id")
		return
	}
	targetImageID := uint(imageID)

	work, err := h.workService.GetPublicWorkByID(workID)
	if err != nil {
		NotFound(c)
		return
	}
	found := false
	for _, img := range work.Images {
		if img.ID == targetImageID {
			found = true
			break
		}
	}
	if !found {
		NotFound(c)
		return
	}

	info, err := h.workService.GetImageEXIF(workID, targetImageID)
	if err != nil {
		if errors.Is(err, service.ErrImageNotFound) {
			NotFound(c)
			return
		}
		if errors.Is(err, service.ErrEXIFUnsupportedSourceType) {
			BadRequest(c, err.Error())
			return
		}
		InternalErrorWithMessage(c, err.Error())
		return
	}

	Success(c, info)
}

func (h *PublicHandler) GetOriginalImage(c *gin.Context) {
	h.servePublicImage(c, "uploads/originals", false)
}

func (h *PublicHandler) GetThumbnailImage(c *gin.Context) {
	h.servePublicImage(c, "uploads/thumbnails", true)
}

func (h *PublicHandler) GetTranscodedImage(c *gin.Context) {
	h.servePublicImage(c, "uploads/transcoded", false)
}

func (h *PublicHandler) servePublicImage(c *gin.Context, prefix string, isThumbnail bool) {
	rawPath := strings.TrimSpace(c.Param("filepath"))
	trimmed := strings.TrimPrefix(rawPath, "/")
	cleaned := filepath.ToSlash(filepath.Clean(trimmed))
	if cleaned == "." || cleaned == "" || strings.HasPrefix(cleaned, "../") || strings.Contains(cleaned, "/../") {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}

	relativePath := prefix + "/" + cleaned
	allowed, err := h.workService.IsPublicImagePath(relativePath, isThumbnail)
	if err != nil {
		InternalError(c)
		return
	}
	if !allowed {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}

	storage, err := service.GetStorageProvider()
	if err != nil {
		InternalError(c)
		return
	}

	file, objectInfo, err := storage.Get(context.Background(), relativePath)
	if err != nil {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}
	defer file.Close()

	contentType := objectInfo.ContentType
	if contentType == "" {
		contentType = mime.TypeByExtension(strings.ToLower(filepath.Ext(relativePath)))
	}
	contentType, inline := service.SafeImageResponseContentType(contentType)
	c.Header("Content-Type", contentType)
	c.Header("X-Content-Type-Options", "nosniff")
	if !inline {
		c.Header("Content-Disposition", "attachment")
	}
	c.Header("Cache-Control", "public, max-age=31536000, immutable")
	c.Status(http.StatusOK)
	_, _ = io.Copy(c.Writer, file)
}
