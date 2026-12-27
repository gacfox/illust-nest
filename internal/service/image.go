package service

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"illust-nest/internal/repository"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime"
	"mime/multipart"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/disintegration/imaging"
	_ "golang.org/x/image/bmp"
	_ "golang.org/x/image/tiff"
	_ "golang.org/x/image/webp"
)

const (
	MaxUploadFileSizeMB    int64 = 50
	MaxUploadFileSizeBytes       = MaxUploadFileSizeMB * 1024 * 1024
	thumbnailMaxWidth            = 400
	thumbnailQuality             = 85
)

var supportedImageExtensions = map[string]struct{}{
	".jpg": {}, ".jpeg": {}, ".png": {}, ".apng": {}, ".gif": {},
	".webp": {}, ".bmp": {}, ".dib": {}, ".tif": {}, ".tiff": {},
	".psd": {}, ".ai": {}, ".heic": {}, ".heif": {}, ".avif": {},
}

func IsSupportedImageFilename(filename string) bool {
	_, ok := supportedImageExtensions[strings.ToLower(filepath.Ext(filename))]
	return ok
}

var allowedUploadFormats = map[string]struct{}{
	"image/jpeg":              {},
	"image/png":               {},
	"image/apng":              {},
	"image/gif":               {},
	"image/webp":              {},
	"image/bmp":               {},
	"image/x-ms-bmp":          {},
	"image/tiff":              {},
	"image/psd":               {},
	"image/x-psd":             {},
	"image/photoshop":         {},
	"image/x-photoshop":       {},
	"application/photoshop":   {},
	"application/x-photoshop": {},
	"application/psd":         {},
	"application/postscript":  {},
	"application/illustrator": {},
	"image/heic":              {},
	"image/heif":              {},
	"image/avif":              {},
}

const logicalUploadPrefix = "uploads/"

type ImageService struct {
	settingRepo *repository.SettingRepository
}

func NewImageService(settingRepo *repository.SettingRepository) *ImageService {
	return &ImageService{settingRepo: settingRepo}
}

func (s *ImageService) UploadImages(files []*multipart.FileHeader) ([]*UploadedImage, error) {
	var uploadedImages []*UploadedImage

	for _, file := range files {
		uploadedImage, err := s.processImage(file)
		if err != nil {
			return nil, err
		}
		uploadedImages = append(uploadedImages, uploadedImage)
	}

	return uploadedImages, nil
}

func (s *ImageService) processImage(file *multipart.FileHeader) (*UploadedImage, error) {
	src, err := file.Open()
	if err != nil {
		return nil, err
	}
	defer src.Close()

	originalBytes, err := io.ReadAll(src)
	if err != nil {
		return nil, err
	}
	return s.processImageBytes(originalBytes, file.Filename, file.Header.Get("Content-Type"), file.Size)
}

// ProcessImportFile processes one persisted import source through the same
// original/thumbnail/transcode pipeline used by direct work uploads.
func (s *ImageService) ProcessImportFile(path, originalFilename string) (*UploadedImage, error) {
	src, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer src.Close()

	info, err := src.Stat()
	if err != nil {
		return nil, err
	}
	originalBytes, err := io.ReadAll(src)
	if err != nil {
		return nil, err
	}
	contentType := mime.TypeByExtension(strings.ToLower(filepath.Ext(originalFilename)))
	return s.processImageBytes(originalBytes, originalFilename, contentType, info.Size())
}

func (s *ImageService) processImageBytes(originalBytes []byte, filename, contentType string, fileSize int64) (_ *UploadedImage, returnErr error) {
	if shouldUseImageMagick(filename, contentType) {
		return s.processImageWithImageMagick(originalBytes, filename, fileSize)
	}

	storage, err := GetStorageProvider()
	if err != nil {
		return nil, err
	}

	img, format, err := image.Decode(bytes.NewReader(originalBytes))
	if err != nil {
		return nil, err
	}

	width := img.Bounds().Dx()
	height := img.Bounds().Dy()

	uuid := generateUUID()
	ext, originalContentType, err := nativeImageMetadata(format, filename)
	if err != nil {
		return nil, err
	}
	originalLogicalPath := s.getStoragePath("originals", uuid, ext)
	thumbnailLogicalPath := s.getStoragePath("thumbnails", uuid, ".jpg")
	transcodedLogicalPath := ""
	if shouldTranscodeOriginal(format, ext, contentType) {
		transcodedLogicalPath = s.getStoragePath("transcoded", uuid+"-transcoded", ".jpg")
	}
	defer func() {
		if returnErr == nil {
			return
		}
		for _, logicalPath := range []string{originalLogicalPath, thumbnailLogicalPath, transcodedLogicalPath} {
			if logicalPath != "" {
				_ = storage.Delete(context.Background(), logicalPath)
			}
		}
	}()
	if err := storage.Put(
		context.Background(),
		originalLogicalPath,
		bytes.NewReader(originalBytes),
		int64(len(originalBytes)),
		originalContentType,
	); err != nil {
		return nil, err
	}

	thumbnailImg := imaging.Resize(img, thumbnailMaxWidth, 0, imaging.Lanczos)
	var thumbnailBuffer bytes.Buffer
	if err := imaging.Encode(&thumbnailBuffer, thumbnailImg, imaging.JPEG, imaging.JPEGQuality(thumbnailQuality)); err != nil {
		return nil, err
	}
	if err := storage.Put(
		context.Background(),
		thumbnailLogicalPath,
		bytes.NewReader(thumbnailBuffer.Bytes()),
		int64(thumbnailBuffer.Len()),
		"image/jpeg",
	); err != nil {
		return nil, err
	}

	if transcodedLogicalPath != "" {
		var transcodedBuffer bytes.Buffer
		if err := imaging.Encode(&transcodedBuffer, img, imaging.JPEG, imaging.JPEGQuality(90)); err != nil {
			return nil, err
		}
		if err := storage.Put(
			context.Background(),
			transcodedLogicalPath,
			bytes.NewReader(transcodedBuffer.Bytes()),
			int64(transcodedBuffer.Len()),
			"image/jpeg",
		); err != nil {
			return nil, err
		}
	}

	return &UploadedImage{
		StoragePath:      originalLogicalPath,
		ThumbnailPath:    thumbnailLogicalPath,
		TranscodedPath:   transcodedLogicalPath,
		FileSize:         fileSize,
		Width:            width,
		Height:           height,
		OriginalFilename: filename,
	}, nil
}

func (s *ImageService) processImageWithImageMagick(originalBytes []byte, filename string, fileSize int64) (_ *UploadedImage, returnErr error) {
	cfg, err := s.getImageMagickSettings()
	if err != nil {
		return nil, err
	}
	if !cfg.Enabled {
		return nil, errors.New("ImageMagick integration is disabled. Please enable it in System Settings")
	}

	storage, err := GetStorageProvider()
	if err != nil {
		return nil, err
	}

	uuid := generateUUID()
	ext, contentType, err := imageMagickOriginalMetadata(filename)
	if err != nil {
		return nil, err
	}
	originalLogicalPath := s.getStoragePath("originals", uuid, ext)
	thumbnailLogicalPath := s.getStoragePath("thumbnails", uuid, ".jpg")
	transcodedLogicalPath := s.getStoragePath("transcoded", uuid+"-transcoded", ".jpg")
	defer func() {
		if returnErr == nil {
			return
		}
		for _, logicalPath := range []string{originalLogicalPath, thumbnailLogicalPath, transcodedLogicalPath} {
			_ = storage.Delete(context.Background(), logicalPath)
		}
	}()

	if err := storage.Put(
		context.Background(),
		originalLogicalPath,
		bytes.NewReader(originalBytes),
		int64(len(originalBytes)),
		contentType,
	); err != nil {
		return nil, err
	}

	tempDir, err := os.MkdirTemp("", "illust-nest-imagemagick-*")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(tempDir)

	tempInputPath := filepath.Join(tempDir, "input"+ext)
	tempThumbPath := filepath.Join(tempDir, "thumbnail.jpg")
	tempTranscodedPath := filepath.Join(tempDir, "transcoded.jpg")

	if err := os.WriteFile(tempInputPath, originalBytes, 0644); err != nil {
		return nil, err
	}

	input := tempInputPath + "[0]"
	if err := runImageMagick(cfg.Version, input, "-auto-orient", "-flatten", "-quality", "92", tempTranscodedPath); err != nil {
		return nil, fmt.Errorf("ImageMagick transcoding failed: %w", err)
	}
	if err := runImageMagick(cfg.Version, input, "-auto-orient", "-flatten", "-thumbnail", "400x", "-quality", "85", tempThumbPath); err != nil {
		return nil, fmt.Errorf("ImageMagick thumbnail generation failed: %w", err)
	}

	transcodedBytes, err := os.ReadFile(tempTranscodedPath)
	if err != nil {
		return nil, err
	}
	thumbnailBytes, err := os.ReadFile(tempThumbPath)
	if err != nil {
		return nil, err
	}
	if err := storage.Put(
		context.Background(),
		transcodedLogicalPath,
		bytes.NewReader(transcodedBytes),
		int64(len(transcodedBytes)),
		"image/jpeg",
	); err != nil {
		return nil, err
	}
	if err := storage.Put(
		context.Background(),
		thumbnailLogicalPath,
		bytes.NewReader(thumbnailBytes),
		int64(len(thumbnailBytes)),
		"image/jpeg",
	); err != nil {
		return nil, err
	}

	transcodedImg, err := imaging.Decode(bytes.NewReader(transcodedBytes))
	if err != nil {
		return nil, fmt.Errorf("failed to open transcoded image: %w", err)
	}
	width := transcodedImg.Bounds().Dx()
	height := transcodedImg.Bounds().Dy()

	return &UploadedImage{
		StoragePath:      originalLogicalPath,
		ThumbnailPath:    thumbnailLogicalPath,
		TranscodedPath:   transcodedLogicalPath,
		FileSize:         fileSize,
		Width:            width,
		Height:           height,
		OriginalFilename: filename,
	}, nil
}

func (s *ImageService) getStoragePath(subDir, uuid, ext string) string {
	now := time.Now()
	year := now.Format("2006")
	month := now.Format("01")
	return fmt.Sprintf("%s%s/%s/%s/%s%s", logicalUploadPrefix, subDir, year, month, uuid, ext)
}

func (s *ImageService) DeleteImage(storagePath, thumbnailPath, transcodedPath string) error {
	storage, err := GetStorageProvider()
	if err != nil {
		return err
	}

	if err := storage.Delete(context.Background(), storagePath); err != nil {
		return err
	}
	if err := storage.Delete(context.Background(), thumbnailPath); err != nil {
		return err
	}
	if strings.TrimSpace(transcodedPath) != "" {
		if err := storage.Delete(context.Background(), transcodedPath); err != nil {
			return err
		}
	}

	return nil
}

func nativeImageMetadata(format, filename string) (string, string, error) {
	switch strings.ToLower(strings.TrimSpace(format)) {
	case "jpeg":
		return ".jpg", "image/jpeg", nil
	case "png":
		if strings.EqualFold(filepath.Ext(filename), ".apng") {
			return ".apng", "image/apng", nil
		}
		return ".png", "image/png", nil
	case "gif":
		return ".gif", "image/gif", nil
	case "bmp":
		return ".bmp", "image/bmp", nil
	case "tiff":
		return ".tiff", "image/tiff", nil
	case "webp":
		return ".webp", "image/webp", nil
	default:
		return "", "", fmt.Errorf("unsupported decoded image format: %s", format)
	}
}

func imageMagickOriginalMetadata(filename string) (string, string, error) {
	switch strings.ToLower(filepath.Ext(filename)) {
	case ".psd":
		return ".psd", "application/octet-stream", nil
	case ".ai":
		return ".ai", "application/postscript", nil
	case ".heic":
		return ".heic", "image/heic", nil
	case ".heif":
		return ".heif", "image/heif", nil
	case ".avif":
		return ".avif", "image/avif", nil
	default:
		return "", "", fmt.Errorf("unsupported original file extension: %s", filepath.Ext(filename))
	}
}

func SafeImageResponseContentType(contentType string) (string, bool) {
	normalized, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(contentType)), ";")
	normalized = strings.TrimSpace(normalized)
	switch normalized {
	case "image/jpeg", "image/png", "image/apng", "image/gif", "image/webp",
		"image/bmp", "image/x-ms-bmp", "image/tiff", "image/heic", "image/heif", "image/avif":
		return normalized, true
	default:
		return "application/octet-stream", false
	}
}

func shouldTranscodeOriginal(format, ext, contentType string) bool {
	cleanFormat := strings.ToLower(strings.TrimSpace(format))
	if cleanFormat == "bmp" || cleanFormat == "tiff" {
		return true
	}

	cleanExt := strings.ToLower(strings.TrimSpace(ext))
	switch cleanExt {
	case ".bmp", ".dib", ".tif", ".tiff":
		return true
	}

	cleanType := strings.ToLower(strings.TrimSpace(contentType))
	return cleanType == "image/bmp" || cleanType == "image/x-ms-bmp" || cleanType == "image/tiff"
}

type imageMagickSettings struct {
	Enabled bool
	Version string
}

func (s *ImageService) getImageMagickSettings() (*imageMagickSettings, error) {
	settings := &imageMagickSettings{
		Enabled: false,
		Version: ImageMagickVersionV7,
	}
	if s.settingRepo == nil {
		return settings, nil
	}

	if enabled, err := s.settingRepo.Get("imagemagick_enabled"); err == nil {
		settings.Enabled = enabled.Value == "true"
	}
	if version, err := s.settingRepo.Get("imagemagick_version"); err == nil {
		settings.Version = normalizeImageMagickVersion(version.Value)
	}
	return settings, nil
}

func shouldUseImageMagickForUpload(file *multipart.FileHeader) bool {
	return shouldUseImageMagick(file.Filename, file.Header.Get("Content-Type"))
}

func shouldUseImageMagick(filename, rawContentType string) bool {
	ext := strings.ToLower(filepath.Ext(filename))
	contentType := strings.ToLower(strings.TrimSpace(rawContentType))
	switch ext {
	case ".psd", ".ai", ".heic", ".heif", ".avif":
		return true
	}
	switch contentType {
	case "image/psd", "image/x-psd", "image/photoshop", "image/x-photoshop",
		"application/photoshop", "application/x-photoshop", "application/psd",
		"application/postscript", "application/illustrator",
		"image/heic", "image/heif", "image/avif":
		return true
	}
	return false
}

func generateUUID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}

func (s *ImageService) ValidateFormat(file *multipart.FileHeader) bool {
	contentType := file.Header.Get("Content-Type")
	if _, ok := allowedUploadFormats[contentType]; ok {
		return true
	}
	// .apng 在部分系统上会被报成 image/png 或 application/octet-stream，按扩展名兜底
	if strings.EqualFold(filepath.Ext(file.Filename), ".apng") {
		switch strings.ToLower(strings.TrimSpace(contentType)) {
		case "image/png", "image/apng", "application/octet-stream", "":
			return true
		}
	}
	return false
}
