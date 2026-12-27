package service

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"fmt"
	"illust-nest/internal/model"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

type zipTestEntry struct {
	name     string
	contents []byte
	mode     os.FileMode
}

func writeTestZIP(t *testing.T, entries []zipTestEntry) string {
	t.Helper()
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	for _, entry := range entries {
		header := &zip.FileHeader{Name: entry.name, Method: zip.Deflate}
		if entry.mode != 0 {
			header.SetMode(entry.mode)
		}
		part, err := writer.CreateHeader(header)
		if err != nil {
			t.Fatalf("create ZIP entry: %v", err)
		}
		if _, err := part.Write(entry.contents); err != nil {
			t.Fatalf("write ZIP entry: %v", err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close ZIP: %v", err)
	}
	path := filepath.Join(t.TempDir(), "archive.zip")
	if err := os.WriteFile(path, buffer.Bytes(), 0600); err != nil {
		t.Fatalf("write ZIP: %v", err)
	}
	return path
}

func writeDeclaredTotalTestZIP(t *testing.T, count int, declaredSize uint32) string {
	t.Helper()
	buffer := &bytes.Buffer{}
	write := func(value interface{}) {
		if err := binary.Write(buffer, binary.LittleEndian, value); err != nil {
			t.Fatalf("write synthetic ZIP: %v", err)
		}
	}
	type centralEntry struct {
		name   string
		offset uint32
	}
	entries := make([]centralEntry, 0, count)
	for i := 0; i < count; i++ {
		name := fmt.Sprintf("%02d.png", i)
		entries = append(entries, centralEntry{name: name, offset: uint32(buffer.Len())})
		write(uint32(0x04034b50))
		write(uint16(20))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint32(0))
		write(uint32(0))
		write(uint32(0))
		write(uint16(len(name)))
		write(uint16(0))
		buffer.WriteString(name)
	}
	centralOffset := buffer.Len()
	for _, entry := range entries {
		write(uint32(0x02014b50))
		write(uint16(20))
		write(uint16(20))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint32(0))
		write(declaredSize)
		write(declaredSize)
		write(uint16(len(entry.name)))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint16(0))
		write(uint32(0))
		write(entry.offset)
		buffer.WriteString(entry.name)
	}
	centralSize := buffer.Len() - centralOffset
	write(uint32(0x06054b50))
	write(uint16(0))
	write(uint16(0))
	write(uint16(count))
	write(uint16(count))
	write(uint32(centralSize))
	write(uint32(centralOffset))
	write(uint16(0))

	path := filepath.Join(t.TempDir(), "declared-total.zip")
	if err := os.WriteFile(path, buffer.Bytes(), 0600); err != nil {
		t.Fatalf("write synthetic ZIP: %v", err)
	}
	return path
}

func TestImportZIPRejectsTraversalAndAbsolutePaths(t *testing.T) {
	for _, name := range []string{"../escape.png", `..\\escape.png`, "/absolute.png", `C:\\absolute.png`, `safe/..\\escape.png`} {
		t.Run(name, func(t *testing.T) {
			archive := writeTestZIP(t, []zipTestEntry{{name: name, contents: []byte("not-an-image")}})
			s := &ImportService{}
			_, err := s.extractZIPArchive(archive, t.TempDir())
			if err == nil {
				t.Fatalf("unsafe ZIP path %q was accepted", name)
			}
		})
	}
}

func TestImportZIPRejectsNestedArchiveAndSymlink(t *testing.T) {
	t.Run("nested", func(t *testing.T) {
		archive := writeTestZIP(t, []zipTestEntry{{name: "nested.zip", contents: []byte("PK")}})
		if _, err := (&ImportService{}).extractZIPArchive(archive, t.TempDir()); err == nil {
			t.Fatal("nested ZIP was accepted")
		}
	})
	t.Run("symlink", func(t *testing.T) {
		archive := writeTestZIP(t, []zipTestEntry{{name: "link.png", contents: []byte("target"), mode: os.ModeSymlink | 0777}})
		if _, err := (&ImportService{}).extractZIPArchive(archive, t.TempDir()); err == nil {
			t.Fatal("ZIP symlink was accepted")
		}
	})
}

func TestImportZIPRejectsOversizedEntryAndCompressionBomb(t *testing.T) {
	t.Run("single file", func(t *testing.T) {
		file := &zip.File{FileHeader: zip.FileHeader{
			Name: "huge.png", UncompressedSize64: uint64(MaxImportFileSizeBytes) + 1, CompressedSize64: 1,
		}}
		if err := validateZIPFileMetadata(file); err == nil {
			t.Fatal("oversized ZIP entry was accepted")
		}
	})
	t.Run("compression ratio", func(t *testing.T) {
		archive := writeTestZIP(t, []zipTestEntry{{name: "bomb.bmp", contents: make([]byte, 2*1024*1024)}})
		if _, err := (&ImportService{}).extractZIPArchive(archive, t.TempDir()); err == nil {
			t.Fatal("ZIP compression bomb was accepted")
		}
	})
}

func TestImportZIPRejectsExcessiveTotalSizeAndItemCount(t *testing.T) {
	t.Run("declared total", func(t *testing.T) {
		archive := writeDeclaredTotalTestZIP(t, 11, uint32(MaxImportFileSizeBytes))
		if _, err := (&ImportService{}).extractZIPArchive(archive, t.TempDir()); err == nil {
			t.Fatal("ZIP with more than 500MB declared content was accepted")
		}
	})
	t.Run("item count", func(t *testing.T) {
		entries := make([]zipTestEntry, MaxImportItems+1)
		for i := range entries {
			entries[i] = zipTestEntry{name: fmt.Sprintf("%03d.png", i), contents: []byte{1}}
		}
		archive := writeTestZIP(t, entries)
		if _, err := (&ImportService{}).extractZIPArchive(archive, t.TempDir()); err == nil {
			t.Fatal("ZIP with more than 100 images was accepted")
		}
	})
}

func TestImportUploadPersistsStreamingBatch(t *testing.T) {
	s, db, root := setupImportServiceTest(t)
	body, contentType := multipartBody(t, map[string][]multipartTestFile{
		"files": {
			{name: "one.png", contents: []byte{1, 2, 3}},
			{name: "two.jpg", contents: []byte{4, 5, 6}},
		},
	})
	req := newMultipartRequest(body, contentType)
	batch, err := s.UploadMultipart(req)
	if err != nil {
		t.Fatalf("upload imports: %v", err)
	}
	if batch.Kind != model.ImportBatchKindImages || batch.Status != model.ImportBatchStatusQueued || batch.TotalCount != 2 {
		t.Fatalf("unexpected batch: %+v", batch)
	}
	var items []model.ImportItem
	if err := db.Where("batch_id = ?", batch.ID).Order("sort_order ASC").Find(&items).Error; err != nil {
		t.Fatalf("load items: %v", err)
	}
	if len(items) != 2 || items[0].ImageHash == "" || items[0].StoragePath != "" {
		t.Fatalf("unexpected staged items: %+v", items)
	}
	for _, item := range items {
		if _, err := os.Stat(item.StagingPath); err != nil {
			t.Fatalf("staged source missing: %v", err)
		}
	}
	entries, err := os.ReadDir(root)
	if err != nil || len(entries) != 1 {
		t.Fatalf("expected one staging batch directory: entries=%v err=%v", entries, err)
	}
}

type multipartTestFile struct {
	name     string
	contents []byte
}

func multipartBody(t *testing.T, fields map[string][]multipartTestFile) (*bytes.Buffer, string) {
	t.Helper()
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)
	for field, files := range fields {
		for _, file := range files {
			part, err := writer.CreateFormFile(field, file.name)
			if err != nil {
				t.Fatalf("create multipart file: %v", err)
			}
			if _, err := part.Write(file.contents); err != nil {
				t.Fatalf("write multipart file: %v", err)
			}
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close multipart body: %v", err)
	}
	return body, writer.FormDataContentType()
}

func newMultipartRequest(body *bytes.Buffer, contentType string) *http.Request {
	req := httptest.NewRequest(http.MethodPost, "/api/imports", body)
	req.Header.Set("Content-Type", contentType)
	return req
}

func TestImportUploadFailureCleansStagingDirectory(t *testing.T) {
	s, _, root := setupImportServiceTest(t)
	body, contentType := multipartBody(t, map[string][]multipartTestFile{
		"files": {
			{name: "one.png", contents: []byte{1, 2, 3}},
			{name: "bad.html", contents: []byte("bad")},
		},
	})
	if _, err := s.UploadMultipart(newMultipartRequest(body, contentType)); err == nil {
		t.Fatal("unsupported upload was accepted")
	}
	entries, err := os.ReadDir(root)
	if err != nil && !os.IsNotExist(err) {
		t.Fatalf("read import root: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("failed upload left staging files behind: %v", entries)
	}
}
