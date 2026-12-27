package service

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"illust-nest/internal/model"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

const (
	MaxImportFileSizeBytes         int64 = 50 * 1024 * 1024
	MaxImportBatchSizeBytes        int64 = 200 * 1024 * 1024
	MaxImportItems                       = 100
	MaxImportZIPExtractedSizeBytes int64 = 500 * 1024 * 1024
	MaxImportZIPCompressionRatio   int64 = 100
)

type stagedImportFile struct {
	item model.ImportItem
}

func (s *ImportService) UploadMultipart(req *http.Request) (*model.ImportBatch, error) {
	if req == nil {
		return nil, importValidationError("multipart request is required")
	}
	reader, err := req.MultipartReader()
	if err != nil {
		return nil, importValidationError("invalid multipart request: %v", err)
	}

	uuid := generateUUID()
	batchDir := s.batchDirectory(uuid)
	if err := os.MkdirAll(batchDir, 0750); err != nil {
		return nil, err
	}
	keepFiles := false
	defer func() {
		if !keepFiles {
			_ = os.RemoveAll(batchDir)
		}
	}()

	kind := model.ImportBatchKindImages
	originalFilename := ""
	archivePath := ""
	staged := make([]stagedImportFile, 0)
	var totalSize int64

	for {
		part, err := reader.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, importValidationError("failed to read multipart request: %v", err)
		}
		fieldName := part.FormName()
		filename := cleanImportFilename(part.FileName())
		if fieldName != "files" && fieldName != "archive" {
			_, _ = io.Copy(io.Discard, io.LimitReader(part, 1024*1024))
			_ = part.Close()
			continue
		}
		if filename == "" {
			_ = part.Close()
			return nil, importValidationError("%s requires a filename", fieldName)
		}

		if fieldName == "archive" {
			if archivePath != "" || len(staged) > 0 {
				_ = part.Close()
				return nil, importValidationError("archive must be the only uploaded file")
			}
			if !strings.EqualFold(filepath.Ext(filename), ".zip") {
				_ = part.Close()
				return nil, importValidationError("archive must be a ZIP file")
			}
			archivePath = filepath.Join(batchDir, "_archive.zip")
			if _, _, err := writeImportStream(archivePath, part, MaxImportFileSizeBytes); err != nil {
				_ = part.Close()
				return nil, err
			}
			kind = model.ImportBatchKindZIP
			originalFilename = filename
			_ = part.Close()
			continue
		}

		if archivePath != "" {
			_ = part.Close()
			return nil, importValidationError("files and archive cannot be mixed")
		}
		if len(staged) >= MaxImportItems {
			_ = part.Close()
			return nil, importValidationError("an import batch cannot contain more than %d images", MaxImportItems)
		}
		if !IsSupportedImageFilename(filename) {
			_ = part.Close()
			return nil, importValidationError("unsupported image extension: %s", filepath.Ext(filename))
		}
		remaining := MaxImportBatchSizeBytes - totalSize
		if remaining <= 0 {
			_ = part.Close()
			return nil, importValidationError("an import batch cannot exceed 200MB")
		}
		limit := MaxImportFileSizeBytes
		if remaining < limit {
			limit = remaining
		}
		item, err := s.stageImportPart(part, batchDir, filename, len(staged), limit)
		_ = part.Close()
		if err != nil {
			return nil, err
		}
		totalSize += item.FileSize
		staged = append(staged, stagedImportFile{item: item})
		if originalFilename == "" {
			originalFilename = filename
		}
	}

	if archivePath != "" {
		var err error
		staged, err = s.extractZIPArchive(archivePath, batchDir)
		if err != nil {
			return nil, err
		}
		if err := os.Remove(archivePath); err != nil && !os.IsNotExist(err) {
			return nil, err
		}
	}
	if len(staged) == 0 {
		return nil, importValidationError("at least one image is required")
	}

	batch := &model.ImportBatch{
		UUID:             uuid,
		Kind:             kind,
		Status:           model.ImportBatchStatusQueued,
		OriginalFilename: originalFilename,
		TotalCount:       len(staged),
	}
	items := make([]model.ImportItem, 0, len(staged))
	for _, file := range staged {
		items = append(items, file.item)
	}
	if err := s.importRepo.CreateBatch(batch, items); err != nil {
		return nil, err
	}
	keepFiles = true
	NotifyImportWorker()
	return batch, nil
}

func cleanImportFilename(filename string) string {
	filename = strings.ReplaceAll(filename, "\x00", "")
	filename = path.Base(strings.ReplaceAll(filename, "\\", "/"))
	if filename == "." || filename == "/" {
		return ""
	}
	if utf8.RuneCountInString(filename) > 255 {
		runes := []rune(filename)
		filename = string(runes[len(runes)-255:])
	}
	return strings.TrimSpace(filename)
}

func (s *ImportService) stageImportPart(reader io.Reader, batchDir, originalFilename string, index int, limit int64) (model.ImportItem, error) {
	filename := fmt.Sprintf("%06d%s", index, strings.ToLower(filepath.Ext(originalFilename)))
	fullPath := filepath.Join(batchDir, filename)
	size, hash, err := writeImportStream(fullPath, reader, limit)
	if err != nil {
		return model.ImportItem{}, err
	}
	return model.ImportItem{
		OriginalFilename: originalFilename,
		ImageHash:        hash,
		FileSize:         size,
		Status:           model.ImportItemStatusQueued,
		SortOrder:        index,
		StagingPath:      fullPath,
	}, nil
}

func writeImportStream(destination string, reader io.Reader, limit int64) (int64, string, error) {
	file, err := os.OpenFile(destination, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return 0, "", err
	}
	hash := sha256.New()
	writer := io.MultiWriter(file, hash)
	written, copyErr := io.Copy(writer, io.LimitReader(reader, limit+1))
	closeErr := file.Close()
	if copyErr != nil {
		return 0, "", copyErr
	}
	if closeErr != nil {
		return 0, "", closeErr
	}
	if written > limit {
		return 0, "", importValidationError("file exceeds the allowed size limit")
	}
	return written, hex.EncodeToString(hash.Sum(nil)), nil
}

func validateZIPEntryName(name string) error {
	if name == "" || strings.ContainsRune(name, '\x00') {
		return importValidationError("ZIP contains an empty or invalid path")
	}
	normalized := strings.ReplaceAll(name, "\\", "/")
	if strings.HasPrefix(normalized, "/") || strings.HasPrefix(normalized, "//") || filepath.IsAbs(name) || filepath.VolumeName(name) != "" {
		return importValidationError("ZIP contains an absolute path: %s", name)
	}
	if len(normalized) >= 2 && normalized[1] == ':' {
		return importValidationError("ZIP contains an absolute path: %s", name)
	}
	for _, segment := range strings.Split(normalized, "/") {
		if segment == ".." {
			return importValidationError("ZIP contains a path traversal entry: %s", name)
		}
	}
	cleaned := path.Clean(normalized)
	if cleaned == "." || cleaned == ".." || strings.HasPrefix(cleaned, "../") {
		return importValidationError("ZIP contains an unsafe path: %s", name)
	}
	return nil
}

func validateZIPFileMetadata(file *zip.File) error {
	if err := validateZIPEntryName(file.Name); err != nil {
		return err
	}
	if file.Mode()&os.ModeSymlink != 0 {
		return importValidationError("ZIP symbolic links are not allowed: %s", file.Name)
	}
	if file.FileInfo().IsDir() {
		return nil
	}
	if !file.Mode().IsRegular() {
		return importValidationError("ZIP contains a non-regular file: %s", file.Name)
	}
	if strings.EqualFold(filepath.Ext(file.Name), ".zip") {
		return importValidationError("nested ZIP archives are not allowed: %s", file.Name)
	}
	if !IsSupportedImageFilename(file.Name) {
		return importValidationError("unsupported image extension in ZIP: %s", file.Name)
	}
	if file.UncompressedSize64 > uint64(MaxImportFileSizeBytes) {
		return importValidationError("ZIP entry exceeds the 50MB single-file limit: %s", file.Name)
	}
	if err := validateZIPCompressionRatio(file.Name, file.UncompressedSize64, file.CompressedSize64); err != nil {
		return err
	}
	return nil
}

func validateZIPCompressionRatio(name string, uncompressed, compressed uint64) error {
	if uncompressed == 0 {
		return nil
	}
	if compressed == 0 {
		return importValidationError("ZIP entry exceeds the 100:1 compression ratio limit: %s", name)
	}
	// Uncompressed entries are capped at 50MB before this check. Therefore a
	// compressed size above 50MB cannot exceed the ratio, and this multiplication
	// is otherwise bounded and overflow-safe.
	if compressed <= uint64(MaxImportFileSizeBytes) && uncompressed > compressed*uint64(MaxImportZIPCompressionRatio) {
		return importValidationError("ZIP entry exceeds the 100:1 compression ratio limit: %s", name)
	}
	return nil
}

func (s *ImportService) extractZIPArchive(archivePath, batchDir string) ([]stagedImportFile, error) {
	reader, err := zip.OpenReader(archivePath)
	if err != nil {
		return nil, importValidationError("invalid ZIP archive: %v", err)
	}
	defer reader.Close()

	staged := make([]stagedImportFile, 0)
	var totalSize int64
	for _, entry := range reader.File {
		if err := validateZIPFileMetadata(entry); err != nil {
			return nil, err
		}
		if entry.FileInfo().IsDir() {
			continue
		}
		if len(staged) >= MaxImportItems {
			return nil, importValidationError("an import batch cannot contain more than %d images", MaxImportItems)
		}
		if entry.UncompressedSize64 > uint64(MaxImportZIPExtractedSizeBytes-totalSize) {
			return nil, importValidationError("ZIP extracted contents cannot exceed 500MB")
		}

		source, err := entry.Open()
		if err != nil {
			return nil, importValidationError("failed to open ZIP entry %s: %v", entry.Name, err)
		}
		originalFilename := cleanImportFilename(entry.Name)
		remaining := MaxImportZIPExtractedSizeBytes - totalSize
		limit := MaxImportFileSizeBytes
		if remaining < limit {
			limit = remaining
		}
		item, stageErr := s.stageImportPart(source, batchDir, originalFilename, len(staged), limit)
		closeErr := source.Close()
		if stageErr != nil {
			return nil, stageErr
		}
		if closeErr != nil {
			return nil, importValidationError("failed to read ZIP entry %s: %v", entry.Name, closeErr)
		}
		if err := validateZIPCompressionRatio(entry.Name, uint64(item.FileSize), entry.CompressedSize64); err != nil {
			return nil, err
		}
		if item.FileSize > MaxImportZIPExtractedSizeBytes-totalSize {
			return nil, importValidationError("ZIP extracted contents cannot exceed 500MB")
		}
		totalSize += item.FileSize
		staged = append(staged, stagedImportFile{item: item})
	}
	if len(staged) == 0 {
		return nil, importValidationError("ZIP archive contains no supported images")
	}
	return staged, nil
}
