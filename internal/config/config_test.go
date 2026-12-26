package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestProductionJWTSecretValidation(t *testing.T) {
	tests := []struct {
		name      string
		mode      string
		ginMode   string
		secret    string
		wantError bool
	}{
		{name: "default placeholder", mode: "release", secret: defaultProductionJWTSecret, wantError: true},
		{name: "empty", mode: "release", secret: "", wantError: true},
		{name: "too short", mode: "release", secret: "short-secret", wantError: true},
		{name: "release environment", mode: "debug", ginMode: "release", secret: defaultProductionJWTSecret, wantError: true},
		{name: "secure production secret", mode: "release", secret: strings.Repeat("a", 32)},
		{name: "development remains allowed", mode: "debug", secret: defaultProductionJWTSecret},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			previous := GlobalConfig
			t.Cleanup(func() { GlobalConfig = previous })
			t.Setenv("GIN_MODE", tt.ginMode)
			path := filepath.Join(t.TempDir(), "config.yaml")
			content := fmt.Sprintf("server:\n  mode: %s\njwt:\n  secret: %q\n", tt.mode, tt.secret)
			if err := os.WriteFile(path, []byte(content), 0600); err != nil {
				t.Fatalf("write config: %v", err)
			}
			err := Load(path)
			if tt.wantError && err == nil {
				t.Fatal("expected invalid production JWT secret to be rejected")
			}
			if !tt.wantError && err != nil {
				t.Fatalf("unexpected config error: %v", err)
			}
		})
	}
}
