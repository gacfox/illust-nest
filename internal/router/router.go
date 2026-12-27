package router

import (
	"context"
	illustnest "illust-nest"
	"illust-nest/internal/config"
	"illust-nest/internal/database"
	"illust-nest/internal/handler"
	"illust-nest/internal/middleware"
	"illust-nest/internal/repository"
	"illust-nest/internal/service"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

var isEmbedded = len(getEmbeddedFS()) > 0

func getEmbeddedFS() []fs.DirEntry {
	entries, _ := illustnest.FrontendFiles.ReadDir("frontend/dist")
	return entries
}

func Setup() *gin.Engine {
	if config.GlobalConfig.Server.Mode == "release" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.New()
	r.Use(gin.Recovery())

	authHandler := setupAuth()
	apiKeyHandler, apiKeyService := setupAPIKey()
	resourceAuth := middleware.AuthWithAPIKey(apiKeyService)
	systemHandler := setupSystem()
	workHandler := setupWork()
	importHandler := setupImport()
	publicHandler := setupPublic()
	tagHandler := setupTag()
	collectionHandler := setupCollection()

	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	r.GET("/openapi.yaml", middleware.APIDocsEnabled(repository.NewSettingRepository(database.DB)), serveOpenAPISpec)

	system := r.Group("/api/system")
	{
		system.GET("/status", systemHandler.GetStatus)
		system.POST("/init", systemHandler.Init)
		system.GET("/settings", resourceAuth, systemHandler.GetSettings)
		system.PUT("/settings", resourceAuth, systemHandler.UpdateSettings)
		system.GET("/statistics", resourceAuth, systemHandler.GetStatistics)
		system.GET("/imagemagick/test", resourceAuth, systemHandler.TestImageMagick)
	}

	auth := r.Group("/api/auth")
	{
		auth.POST("/login", authHandler.Login)
		auth.GET("/me", resourceAuth, authHandler.Me)
		auth.PUT("/password", middleware.Auth(), authHandler.ChangePassword)
		auth.PUT("/reset-password", middleware.Auth(), authHandler.ResetPassword)
		auth.POST("/refresh", middleware.Auth(), authHandler.RefreshToken)
	}

	public := r.Group("/api/public")
	{
		settingRepo := repository.NewSettingRepository(database.DB)
		public.Use(middleware.PublicGalleryEnabled(settingRepo))
		publicTags := public.Group("/tags")
		{
			publicTags.GET("", publicHandler.ListTags)
		}
		publicWorks := public.Group("/works")
		{
			publicWorks.GET("", publicHandler.ListWorks)
			publicWorks.GET("/:id", publicHandler.GetWork)
			publicWorks.GET("/:id/images/:imageId/exif", publicHandler.GetImageEXIF)
		}

		publicImages := public.Group("/images")
		{
			publicImages.GET("/originals/*filepath", publicHandler.GetOriginalImage)
			publicImages.GET("/transcoded/*filepath", publicHandler.GetTranscodedImage)
			publicImages.GET("/thumbnails/*filepath", publicHandler.GetThumbnailImage)
		}
	}

	apiKeys := r.Group("/api/api-keys")
	apiKeys.Use(middleware.Auth())
	{
		apiKeys.GET("", apiKeyHandler.List)
		apiKeys.POST("", apiKeyHandler.Create)
		apiKeys.DELETE("/:id", apiKeyHandler.Revoke)
	}

	api := r.Group("/api")
	api.Use(resourceAuth)
	{
		works := api.Group("/works")
		{
			works.POST("/from-import", importHandler.CreateWork)
			works.GET("", workHandler.List)
			works.GET("/export/images", workHandler.ExportImages)
			works.POST("/images/duplicates", workHandler.CheckDuplicateImages)
			works.POST("", workHandler.Create)
			works.GET("/:id/download", workHandler.DownloadImages)
			works.GET("/:id/images/:imageId/exif", workHandler.GetImageEXIF)
			works.GET("/:id", workHandler.Get)
			works.PUT("/:id", workHandler.Update)
			works.DELETE("/:id", workHandler.Delete)
			works.DELETE("/batch", workHandler.BatchDelete)
			works.PUT("/batch/public", workHandler.BatchUpdatePublic)
			works.POST("/:id/images", workHandler.AddImages)
			works.DELETE("/:id/images/:imageId", workHandler.DeleteImage)
			works.PUT("/:id/images/order", workHandler.UpdateImageOrder)
			works.PUT("/:id/images/:imageId/ai-metadata", workHandler.UpdateImageAIMetadata)
		}

		imports := api.Group("/imports")
		{
			imports.POST("", importHandler.Upload)
			imports.GET("", importHandler.List)
			imports.GET("/summary", importHandler.Summary)
			imports.GET("/:id", importHandler.Get)
			imports.POST("/:id/retry", importHandler.Retry)
			imports.DELETE("/:id", importHandler.Delete)
			imports.DELETE("/items/:itemId", importHandler.DeleteItem)
		}

		tags := api.Group("/tags")
		{
			tags.GET("", tagHandler.List)
			tags.POST("", tagHandler.Create)
			tags.PUT("/:id", tagHandler.Update)
			tags.DELETE("/:id", tagHandler.Delete)
			tags.POST("/batch", tagHandler.BatchCreate)
		}

		collections := api.Group("/collections")
		{
			collections.GET("/tree", collectionHandler.Tree)
			collections.GET("/by-work/:workId", collectionHandler.GetByWork)
			collections.PUT("/by-work/:workId", collectionHandler.SyncByWork)
			collections.GET("/:id", collectionHandler.Get)
			collections.GET("/:id/works", collectionHandler.GetWorks)
			collections.POST("", collectionHandler.Create)
			collections.PUT("/:id", collectionHandler.Update)
			collections.DELETE("/:id", collectionHandler.Delete)
			collections.PUT("/order", collectionHandler.UpdateSortOrder)
			collections.POST("/:id/works", collectionHandler.AddWorks)
			collections.DELETE("/:id/works", collectionHandler.RemoveWorks)
			collections.PUT("/:id/works/order", collectionHandler.UpdateWorkSortOrder)
		}
	}

	images := r.Group("/api/images")
	images.Use(resourceAuth)
	{
		images.GET("/originals/*filepath", serveOriginalImage)
		images.GET("/transcoded/*filepath", serveTranscodedImage)
		images.GET("/thumbnails/*filepath", serveThumbnailImage)
	}

	r.NoRoute(serveFrontend)

	return r
}

func setupAuth() *handler.AuthHandler {
	userRepo := repository.NewUserRepository(database.DB)
	authService := service.NewAuthService(userRepo)
	return handler.NewAuthHandler(authService)
}

func setupAPIKey() (*handler.APIKeyHandler, *service.APIKeyService) {
	apiKeyRepo := repository.NewAPIKeyRepository(database.DB)
	userRepo := repository.NewUserRepository(database.DB)
	apiKeyService := service.NewAPIKeyService(apiKeyRepo, userRepo)
	return handler.NewAPIKeyHandler(apiKeyService), apiKeyService
}

func setupSystem() *handler.SystemHandler {
	settingRepo := repository.NewSettingRepository(database.DB)
	userRepo := repository.NewUserRepository(database.DB)
	workRepo := repository.NewWorkRepository(database.DB)
	tagRepo := repository.NewTagRepository(database.DB)
	collectionRepo := repository.NewCollectionRepository(database.DB)
	authService := service.NewAuthService(userRepo)
	systemService := service.NewSystemService(
		settingRepo,
		userRepo,
		workRepo,
		tagRepo,
		collectionRepo,
		authService,
	)
	return handler.NewSystemHandler(systemService)
}

func setupWork() *handler.WorkHandler {
	workRepo := repository.NewWorkRepository(database.DB)
	tagRepo := repository.NewTagRepository(database.DB)
	settingRepo := repository.NewSettingRepository(database.DB)
	imageService := service.NewImageService(settingRepo)
	workService := service.NewWorkService(workRepo, tagRepo, imageService)
	return handler.NewWorkHandler(workService, imageService)
}

func setupImport() *handler.ImportHandler {
	importRepo := repository.NewImportRepository(database.DB)
	workRepo := repository.NewWorkRepository(database.DB)
	tagRepo := repository.NewTagRepository(database.DB)
	settingRepo := repository.NewSettingRepository(database.DB)
	imageService := service.NewImageService(settingRepo)
	workService := service.NewWorkService(workRepo, tagRepo, imageService)
	importService := service.NewImportService(importRepo, workService, imageService)
	service.StartImportWorker(importService)
	return handler.NewImportHandler(importService)
}

func setupPublic() *handler.PublicHandler {
	workRepo := repository.NewWorkRepository(database.DB)
	tagRepo := repository.NewTagRepository(database.DB)
	settingRepo := repository.NewSettingRepository(database.DB)
	imageService := service.NewImageService(settingRepo)
	workService := service.NewWorkService(workRepo, tagRepo, imageService)
	tagService := service.NewTagService(tagRepo)
	return handler.NewPublicHandler(workService, tagService)
}

func setupTag() *handler.TagHandler {
	tagRepo := repository.NewTagRepository(database.DB)
	tagService := service.NewTagService(tagRepo)
	return handler.NewTagHandler(tagService)
}

func setupCollection() *handler.CollectionHandler {
	collectionRepo := repository.NewCollectionRepository(database.DB)
	workRepo := repository.NewWorkRepository(database.DB)
	collectionService := service.NewCollectionService(collectionRepo, workRepo)
	return handler.NewCollectionHandler(collectionService)
}

func serveOriginalImage(c *gin.Context) {
	serveImage(c, "uploads/originals", c.Param("filepath"))
}

func serveThumbnailImage(c *gin.Context) {
	serveImage(c, "uploads/thumbnails", c.Param("filepath"))
}

func serveTranscodedImage(c *gin.Context) {
	serveImage(c, "uploads/transcoded", c.Param("filepath"))
}

func serveImage(c *gin.Context, logicalPrefix, rawPath string) {
	trimmed := strings.TrimSpace(strings.TrimPrefix(rawPath, "/"))
	cleaned := filepath.ToSlash(filepath.Clean(trimmed))
	if cleaned == "." || cleaned == "" || strings.HasPrefix(cleaned, "../") || strings.Contains(cleaned, "/../") {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}
	logicalPath := logicalPrefix + "/" + cleaned

	storage, err := service.GetStorageProvider()
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	file, objectInfo, err := storage.Get(context.Background(), logicalPath)
	if err != nil {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}
	defer file.Close()
	contentType := objectInfo.ContentType
	if contentType == "" {
		contentType = mime.TypeByExtension(strings.ToLower(filepath.Ext(logicalPath)))
	}
	contentType, inline := service.SafeImageResponseContentType(contentType)
	c.Header("Content-Type", contentType)
	c.Header("X-Content-Type-Options", "nosniff")
	if !inline {
		c.Header("Content-Disposition", "attachment")
	}
	c.Header("Cache-Control", "max-age=31536000")
	c.Status(http.StatusOK)
	_, _ = io.Copy(c.Writer, file)
}

func serveOpenAPISpec(c *gin.Context) {
	data, err := illustnest.FrontendFiles.ReadFile("frontend/dist/openapi.yaml")
	if err != nil {
		data, err = os.ReadFile(filepath.Join("frontend", "dist", "openapi.yaml"))
	}
	if err != nil {
		c.String(http.StatusNotFound, "openapi specification not found")
		return
	}

	c.Header("Cache-Control", "no-cache")
	c.Data(http.StatusOK, "text/yaml; charset=utf-8", data)
}

func serveFrontend(c *gin.Context) {
	if strings.HasPrefix(c.Request.URL.Path, "/api/") {
		handler.NotFound(c)
		return
	}

	if isEmbedded {
		serveEmbeddedFrontend(c)
	} else {
		serveStaticFrontend(c)
	}
}

func serveEmbeddedFrontend(c *gin.Context) {
	reqPath := strings.TrimPrefix(c.Request.URL.Path, "/")
	reqPath = path.Clean(reqPath)
	if reqPath == "." || reqPath == "" {
		reqPath = "index.html"
	}

	sub, err := fs.Sub(illustnest.FrontendFiles, "frontend/dist")
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to access embedded files")
		return
	}

	file, err := sub.Open(reqPath)
	if err != nil || isPathDir(sub, reqPath) {
		reqPath = "index.html"
		file, err = sub.Open(reqPath)
		if err != nil {
			c.String(http.StatusNotFound, "frontend index not found")
			return
		}
	}
	defer file.Close()

	content, err := io.ReadAll(file)
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to read file")
		return
	}

	contentType := getContentType(reqPath)
	c.Header("Content-Type", contentType)
	c.Header("Cache-Control", getFrontendCacheControl(reqPath))
	c.Status(http.StatusOK)
	c.Writer.Write(content)
}

func serveStaticFrontend(c *gin.Context) {
	staticRoot := "./frontend/dist"

	staticRootAbs, err := filepath.Abs(staticRoot)
	if err != nil {
		c.String(http.StatusInternalServerError, "invalid web static directory")
		return
	}

	requestPath := strings.TrimPrefix(c.Request.URL.Path, "/")
	requestPath = filepath.Clean(requestPath)
	if requestPath == "." || requestPath == string(filepath.Separator) {
		requestPath = ""
	}

	if requestPath != "" {
		candidate := filepath.Join(staticRootAbs, requestPath)
		candidateAbs, absErr := filepath.Abs(candidate)
		if absErr == nil &&
			(candidateAbs == staticRootAbs || strings.HasPrefix(candidateAbs, staticRootAbs+string(os.PathSeparator))) {
			if stat, statErr := os.Stat(candidateAbs); statErr == nil && !stat.IsDir() {
				c.File(candidateAbs)
				return
			}
		}
	}

	indexPath := filepath.Join(staticRootAbs, "index.html")
	if _, statErr := os.Stat(indexPath); statErr != nil {
		c.String(http.StatusNotFound, "frontend index not found")
		return
	}
	c.File(indexPath)
}

func isPathDir(sub fs.FS, reqPath string) bool {
	info, err := fs.Stat(sub, reqPath)
	return err != nil || info.IsDir()
}

func getFrontendCacheControl(filePath string) string {
	if filePath == "index.html" {
		return "no-cache"
	}
	return "max-age=31536000, immutable"
}

func getContentType(filePath string) string {
	ext := strings.ToLower(filepath.Ext(filePath))
	switch ext {
	case ".html":
		return "text/html"
	case ".js":
		return "application/javascript"
	case ".css":
		return "text/css"
	case ".json":
		return "application/json"
	case ".png":
		return "image/png"
	case ".apng":
		return "image/apng"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".gif":
		return "image/gif"
	case ".svg":
		return "image/svg+xml"
	case ".ico":
		return "image/x-icon"
	case ".woff":
		return "font/woff"
	case ".woff2":
		return "font/woff2"
	case ".ttf":
		return "font/ttf"
	case ".eot":
		return "application/vnd.ms-fontobject"
	default:
		return "application/octet-stream"
	}
}
