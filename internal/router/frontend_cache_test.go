package router

import "testing"

func TestFrontendCacheControl(t *testing.T) {
	if got := getFrontendCacheControl("index.html"); got != "no-cache" {
		t.Fatalf("HTML entry must be revalidated, got %q", got)
	}
	if got := getFrontendCacheControl("assets/index-a1b2c3.js"); got != "max-age=31536000, immutable" {
		t.Fatalf("hashed assets should be cached immutably, got %q", got)
	}
}
