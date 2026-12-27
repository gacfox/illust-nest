package handler

import (
	"net/url"
	"strings"
	"testing"
)

func TestAttachmentContentDispositionSupportsUTF8Filename(t *testing.T) {
	filename := "工作区验收作品（已编辑）-P1.jpg"
	header := attachmentContentDisposition(filename)
	if strings.Contains(header, filename) {
		t.Fatal("raw UTF-8 filename must not be placed in the HTTP header")
	}
	if !strings.Contains(header, `-P1.jpg"; filename*=UTF-8''`) {
		t.Fatalf("unexpected ASCII fallback: %s", header)
	}
	marker := "filename*=UTF-8''"
	index := strings.Index(header, marker)
	if index < 0 {
		t.Fatalf("missing RFC 5987 filename: %s", header)
	}
	decoded, err := url.PathUnescape(header[index+len(marker):])
	if err != nil {
		t.Fatalf("decode filename: %v", err)
	}
	if decoded != filename {
		t.Fatalf("expected %q, got %q", filename, decoded)
	}
}
