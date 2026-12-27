package handler

import (
	"archive/zip"
	"context"
	"encoding/json"
	"errors"
	"illust-nest/internal/service"
	"io"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"
)

type WorkHandler struct {
	workService  *service.WorkService
	imageService *service.ImageService
}

func NewWorkHandler(workService *service.WorkService, imageService *service.ImageService) *WorkHandler {
	return &WorkHandler{
		workService:  workService,
		imageService: imageService,
	}
}

func attachmentContentDisposition(filename string) string {
	asciiFallback := strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') ||
			(r >= '0' && r <= '9') || r == '.' || r == '_' || r == '-' {
			return r
		}
		return '_'
	}, filename)
	if asciiFallback == "" {
		asciiFallback = "download"
	}
	return `attachment; filename="` + asciiFallback + `"; filename*=UTF-8''` + url.PathEscape(filename)
}

func (h *WorkHandler) List(c *gin.Context) {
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

	var isPublic *bool
	if p := c.Query("is_public"); p != "" {
		if val, err := strconv.ParseBool(p); err == nil {
			isPublic = &val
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
		IsPublic:      isPublic,
		SortBy:        c.DefaultQuery("sort_by", "created_at"),
		SortOrder:     c.DefaultQuery("sort_order", "desc"),
	}

	result, err := h.workService.GetWorks(params)
	if err != nil {
		InternalError(c)
		return
	}

	Success(c, result)
}

func (h *WorkHandler) Get(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	work, err := h.workService.GetWorkByID(uint(id))
	if err != nil {
		NotFound(c)
		return
	}

	Success(c, work)
}

func (h *WorkHandler) Create(c *gin.Context) {
	form, err := c.MultipartForm()
	if err != nil {
		BadRequest(c, err.Error())
		return
	}

	title := form.Value["title"][0]
	description := ""
	if len(form.Value["description"]) > 0 {
		description = form.Value["description"][0]
	}

	rating := 0
	if len(form.Value["rating"]) > 0 {
		if val, err := strconv.Atoi(form.Value["rating"][0]); err == nil && val >= 0 && val <= 5 {
			rating = val
		}
	}

	isPublic := false
	if len(form.Value["is_public"]) > 0 {
		if val, err := strconv.ParseBool(form.Value["is_public"][0]); err == nil {
			isPublic = val
		}
	}

	var tagIDs []uint
	if len(form.Value["tag_ids"]) > 0 {
		ids, err := h.workService.ParseTagIDs(form.Value["tag_ids"][0])
		if err == nil {
			tagIDs = ids
		}
	}

	req := &service.CreateWorkRequest{
		Title:       title,
		Description: description,
		Rating:      rating,
		IsPublic:    isPublic,
		TagIDs:      tagIDs,
	}

	files := form.File["images"]
	if len(files) == 0 {
		BadRequest(c, "at least one image is required")
		return
	}

	for _, file := range files {
		if file.Size > service.MaxUploadFileSizeBytes {
			BadRequest(c, "文件大小不能超过50MB")
			return
		}
	}

	uploadedImages, err := h.imageService.UploadImages(files)
	if err != nil {
		InternalErrorWithMessage(c, err.Error())
		return
	}

	imageHashes := parseImageHashes(form.Value["image_hashes"])
	aiMetadataList, err := parseImageAIMetadata(form.Value["image_ai_metadata"])
	if err != nil {
		BadRequest(c, err.Error())
		return
	}
	for i := range uploadedImages {
		if i < len(imageHashes) {
			uploadedImages[i].ImageHash = imageHashes[i]
		}
		if i < len(aiMetadataList) {
			uploadedImages[i].AIMetadata = aiMetadataList[i]
		}
	}

	work, err := h.workService.CreateWork(req, uploadedImages)
	if err != nil {
		InternalErrorWithMessage(c, err.Error())
		return
	}

	Success(c, work)
}

func (h *WorkHandler) Update(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	var req service.UpdateWorkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	work, err := h.workService.UpdateWork(uint(id), &req)
	if err != nil {
		if errors.Is(err, service.ErrWorkNotFound) {
			NotFound(c)
		} else {
			InternalErrorWithMessage(c, err.Error())
		}
		return
	}

	Success(c, work)
}

func (h *WorkHandler) Delete(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	if err := h.workService.DeleteWork(uint(id)); err != nil {
		if errors.Is(err, service.ErrWorkNotFound) {
			NotFound(c)
		} else {
			InternalError(c)
		}
		return
	}

	Success(c, nil)
}

func (h *WorkHandler) DownloadImages(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}
	workID := uint(id)

	work, err := h.workService.GetWorkByID(workID)
	if err != nil {
		NotFound(c)
		return
	}
	if len(work.Images) == 0 {
		BadRequest(c, "work has no images")
		return
	}

	imageIDParam := strings.TrimSpace(c.Query("image_id"))
	if imageIDParam == "" {
		h.downloadAllOriginalsAsZip(c, work)
		return
	}

	imageID, parseErr := strconv.ParseUint(imageIDParam, 10, 32)
	if parseErr != nil {
		BadRequest(c, "invalid image id")
		return
	}

	var target *service.ImageInfo
	for i := range work.Images {
		if work.Images[i].ID == uint(imageID) {
			target = &work.Images[i]
			break
		}
	}
	if target == nil || strings.TrimSpace(target.OriginalPath) == "" {
		NotFound(c)
		return
	}

	storage, err := service.GetStorageProvider()
	if err != nil {
		InternalError(c)
		return
	}
	reader, _, err := storage.Get(context.Background(), target.OriginalPath)
	if err != nil {
		NotFound(c)
		return
	}
	defer reader.Close()

	ext := filepath.Ext(target.OriginalPath)
	if ext == "" {
		ext = ".bin"
	}
	filename := sanitizeFilename(work.Title)
	if filename == "" {
		filename = "work-" + strconv.FormatUint(uint64(workID), 10)
	}
	filename = filename + "-P" + strconv.FormatUint(uint64(target.SortOrder+1), 10) + ext
	c.Header("Content-Disposition", attachmentContentDisposition(filename))
	c.Header("Content-Type", "application/octet-stream")
	c.Status(200)
	_, _ = io.Copy(c.Writer, reader)
}

func (h *WorkHandler) GetImageEXIF(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	imageIDParam := c.Param("imageId")
	imageID, err := strconv.ParseUint(imageIDParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid image id")
		return
	}

	info, err := h.workService.GetImageEXIF(uint(id), uint(imageID))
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

func (h *WorkHandler) downloadAllOriginalsAsZip(c *gin.Context, work *service.WorkInfo) {
	filename := sanitizeFilename(work.Title)
	if filename == "" {
		filename = "work-" + strconv.FormatUint(uint64(work.ID), 10)
	}
	filename += "-originals.zip"

	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", attachmentContentDisposition(filename))
	c.Status(200)

	zipWriter := zip.NewWriter(c.Writer)
	defer zipWriter.Close()
	storage, err := service.GetStorageProvider()
	if err != nil {
		return
	}

	for i := range work.Images {
		image := work.Images[i]
		if strings.TrimSpace(image.OriginalPath) == "" {
			continue
		}

		file, _, err := storage.Get(context.Background(), image.OriginalPath)
		if err != nil {
			continue
		}

		ext := filepath.Ext(image.OriginalPath)
		if ext == "" {
			ext = ".bin"
		}
		entryName := "P" + strconv.FormatUint(uint64(image.SortOrder+1), 10) + ext
		entryWriter, err := zipWriter.Create(entryName)
		if err != nil {
			file.Close()
			continue
		}

		_, copyErr := io.Copy(entryWriter, file)
		file.Close()
		if copyErr != nil {
			continue
		}
	}
}

func sanitizeFilename(input string) string {
	name := strings.TrimSpace(input)
	if name == "" {
		return ""
	}
	invalid := []string{`\\`, "/", ":", "*", "?", `"`, "<", ">", "|"}
	for _, token := range invalid {
		name = strings.ReplaceAll(name, token, "_")
	}
	return name
}

type BatchDeleteRequest struct {
	IDs []uint `json:"ids" binding:"required,min=1"`
}

type BatchDeleteResponse struct {
	DeletedCount int64 `json:"deleted_count"`
}

func (h *WorkHandler) BatchDelete(c *gin.Context) {
	var req BatchDeleteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	count, err := h.workService.BatchDeleteWorks(req.IDs)
	if err != nil {
		InternalError(c)
		return
	}

	Success(c, &BatchDeleteResponse{DeletedCount: count})
}

func (h *WorkHandler) AddImages(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}
	if _, err := h.workService.GetWorkByID(uint(id)); err != nil {
		NotFound(c)
		return
	}

	form, err := c.MultipartForm()
	if err != nil {
		BadRequest(c, err.Error())
		return
	}

	files := form.File["images"]
	if len(files) == 0 {
		BadRequest(c, "at least one image is required")
		return
	}
	for _, file := range files {
		if file.Size > service.MaxUploadFileSizeBytes {
			BadRequest(c, "文件大小不能超过50MB")
			return
		}
	}

	uploadedImages, err := h.imageService.UploadImages(files)
	if err != nil {
		InternalErrorWithMessage(c, err.Error())
		return
	}

	imageHashes := parseImageHashes(form.Value["image_hashes"])
	aiMetadataList, err := parseImageAIMetadata(form.Value["image_ai_metadata"])
	if err != nil {
		BadRequest(c, err.Error())
		return
	}
	for i := range uploadedImages {
		if i < len(imageHashes) {
			uploadedImages[i].ImageHash = imageHashes[i]
		}
		if i < len(aiMetadataList) {
			uploadedImages[i].AIMetadata = aiMetadataList[i]
		}
	}

	images, err := h.workService.AddImages(uint(id), uploadedImages)
	if err != nil {
		InternalErrorWithMessage(c, err.Error())
		return
	}

	Success(c, gin.H{"images": images})
}

func (h *WorkHandler) DeleteImage(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	imageIDParam := c.Param("imageId")
	imageID, err := strconv.ParseUint(imageIDParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid image id")
		return
	}

	if err := h.workService.DeleteImage(uint(id), uint(imageID)); err != nil {
		if errors.Is(err, service.ErrImageNotFound) {
			NotFound(c)
			return
		}
		if errors.Is(err, service.ErrWorkNotFound) || errors.Is(err, service.ErrCannotDeleteLastImage) {
			BadRequest(c, err.Error())
		} else {
			InternalError(c)
		}
		return
	}

	Success(c, nil)
}

type UpdateImageOrderRequest struct {
	ImageIDs []uint `json:"image_ids" binding:"required,min=1"`
}

type UpdateImageAIMetadataRequest struct {
	AIMetadata *service.AIImageMetadata `json:"ai_metadata"`
}

func (h *WorkHandler) UpdateImageOrder(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	var req UpdateImageOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	if err := h.workService.UpdateImageOrder(uint(id), req.ImageIDs); err != nil {
		InternalError(c)
		return
	}

	Success(c, nil)
}

func (h *WorkHandler) UpdateImageAIMetadata(c *gin.Context) {
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid work id")
		return
	}

	imageIDParam := c.Param("imageId")
	imageID, err := strconv.ParseUint(imageIDParam, 10, 32)
	if err != nil {
		BadRequest(c, "invalid image id")
		return
	}

	var req UpdateImageAIMetadataRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	if err := h.workService.UpdateImageAIMetadata(uint(id), uint(imageID), req.AIMetadata); err != nil {
		if errors.Is(err, service.ErrImageNotFound) {
			NotFound(c)
			return
		}
		if errors.Is(err, service.ErrAIMetadataRequiredFields) {
			BadRequest(c, err.Error())
			return
		}
		InternalErrorWithMessage(c, err.Error())
		return
	}

	Success(c, nil)
}

func (h *WorkHandler) CheckDuplicateImages(c *gin.Context) {
	var req service.DuplicateImageCheckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}

	duplicates, err := h.workService.CheckDuplicateImages(req.ImageHashes, req.ExcludeWorkID)
	if err != nil {
		InternalErrorWithMessage(c, err.Error())
		return
	}

	Success(c, service.DuplicateImageCheckResponse{
		Duplicates: duplicates,
	})
}

type BatchUpdatePublicRequest struct {
	IDs      []uint `json:"ids" binding:"required,min=1"`
	IsPublic *bool  `json:"is_public" binding:"required"`
}

type BatchUpdatePublicResponse struct {
	UpdatedCount int64 `json:"updated_count"`
}

func (h *WorkHandler) BatchUpdatePublic(c *gin.Context) {
	var req BatchUpdatePublicRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		BadRequest(c, err.Error())
		return
	}
	if req.IsPublic == nil {
		BadRequest(c, "is_public is required")
		return
	}

	count, err := h.workService.BatchUpdatePublicStatus(req.IDs, *req.IsPublic)
	if err != nil {
		InternalError(c)
		return
	}

	Success(c, &BatchUpdatePublicResponse{UpdatedCount: count})
}

func (h *WorkHandler) ExportImages(c *gin.Context) {
	records, err := h.workService.ListExportImages()
	if err != nil {
		InternalError(c)
		return
	}

	filename := "illust-nest-images-" + time.Now().Format("20060102-150405") + ".zip"
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", attachmentContentDisposition(filename))
	c.Status(200)

	zipWriter := zip.NewWriter(c.Writer)
	defer zipWriter.Close()

	added := make(map[string]struct{}, len(records))
	storage, err := service.GetStorageProvider()
	if err != nil {
		InternalError(c)
		return
	}
	for _, record := range records {
		cleanPath, err := service.NormalizeLogicalUploadPath(record.Path)
		if err != nil {
			continue
		}
		if _, exists := added[cleanPath]; exists {
			continue
		}

		file, _, err := storage.Get(context.Background(), cleanPath)
		if err != nil {
			continue
		}

		entryName := filepath.ToSlash(cleanPath)
		entryWriter, err := zipWriter.Create(entryName)
		if err != nil {
			file.Close()
			continue
		}

		_, _ = io.Copy(entryWriter, file)
		file.Close()
		added[cleanPath] = struct{}{}
	}

	indexFile := excelize.NewFile()
	defer indexFile.Close()

	sheetName := "索引"
	defaultSheet := indexFile.GetSheetName(indexFile.GetActiveSheetIndex())
	if defaultSheet != sheetName {
		indexFile.SetSheetName(defaultSheet, sheetName)
	}

	headers := []string{"路径", "标题", "描述", "标签", "评分", "创建时间"}
	for idx, header := range headers {
		cell, _ := excelize.CoordinatesToCellName(idx+1, 1)
		_ = indexFile.SetCellValue(sheetName, cell, header)
	}

	for rowIndex, record := range records {
		row := rowIndex + 2
		pathCell, _ := excelize.CoordinatesToCellName(1, row)
		titleCell, _ := excelize.CoordinatesToCellName(2, row)
		descCell, _ := excelize.CoordinatesToCellName(3, row)
		tagsCell, _ := excelize.CoordinatesToCellName(4, row)
		ratingCell, _ := excelize.CoordinatesToCellName(5, row)
		createdAtCell, _ := excelize.CoordinatesToCellName(6, row)

		_ = indexFile.SetCellValue(sheetName, pathCell, filepath.ToSlash(filepath.Clean(record.Path)))
		_ = indexFile.SetCellValue(sheetName, titleCell, record.Title)
		_ = indexFile.SetCellValue(sheetName, descCell, record.Description)
		_ = indexFile.SetCellValue(sheetName, tagsCell, record.Tags)
		_ = indexFile.SetCellValue(sheetName, ratingCell, record.Rating)
		_ = indexFile.SetCellValue(sheetName, createdAtCell, record.CreatedAt)
	}

	_ = indexFile.SetColWidth(sheetName, "A", "A", 52)
	_ = indexFile.SetColWidth(sheetName, "B", "B", 24)
	_ = indexFile.SetColWidth(sheetName, "C", "C", 36)
	_ = indexFile.SetColWidth(sheetName, "D", "D", 24)
	_ = indexFile.SetColWidth(sheetName, "E", "E", 10)
	_ = indexFile.SetColWidth(sheetName, "F", "F", 22)

	indexBuffer, err := indexFile.WriteToBuffer()
	if err != nil {
		return
	}
	indexEntry, err := zipWriter.Create("index.xlsx")
	if err != nil {
		return
	}
	_, _ = indexEntry.Write(indexBuffer.Bytes())
}

func parseImageHashes(values []string) []string {
	hashes := make([]string, 0, len(values))
	for _, raw := range values {
		for _, part := range strings.Split(raw, ",") {
			hash := strings.TrimSpace(part)
			if hash == "" {
				continue
			}
			hashes = append(hashes, hash)
		}
	}
	return hashes
}

func parseImageAIMetadata(values []string) ([]*service.AIImageMetadata, error) {
	result := make([]*service.AIImageMetadata, 0, len(values))
	for _, raw := range values {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" {
			result = append(result, nil)
			continue
		}
		var metadata service.AIImageMetadata
		if err := json.Unmarshal([]byte(trimmed), &metadata); err != nil {
			return nil, err
		}
		result = append(result, &metadata)
	}
	return result, nil
}
