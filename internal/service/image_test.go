package service

import "testing"

func TestNativeImageMetadataUsesDecodedFormat(t *testing.T) {
	ext, contentType, err := nativeImageMetadata("png", "malicious.html")
	if err != nil || ext != ".png" || contentType != "image/png" {
		t.Fatalf("unexpected png metadata: %s, %s, %v", ext, contentType, err)
	}
	ext, contentType, err = nativeImageMetadata("png", "animation.apng")
	if err != nil || ext != ".apng" || contentType != "image/apng" {
		t.Fatalf("unexpected apng metadata: %s, %s, %v", ext, contentType, err)
	}
}

func TestImageMagickRejectsUnsafeExtension(t *testing.T) {
	if _, _, err := imageMagickOriginalMetadata("malicious.html"); err == nil {
		t.Fatal("HTML extension should be rejected")
	}
}

func TestSafeImageResponseContentType(t *testing.T) {
	if contentType, inline := SafeImageResponseContentType("text/html"); inline || contentType != "application/octet-stream" {
		t.Fatalf("HTML should be forced to download: %s, %v", contentType, inline)
	}
	if contentType, inline := SafeImageResponseContentType("image/png; charset=binary"); !inline || contentType != "image/png" {
		t.Fatalf("PNG should remain inline: %s, %v", contentType, inline)
	}
}
