package main

import (
	"context"
	"strings"
	"testing"

	"github.com/sevico/muxray/desktop/internal/locale"
	"github.com/sevico/muxray/internal/buildinfo"
)

func TestDesktopTitleBuildVersion(t *testing.T) {
	// appOptions only constructs configuration; this test never starts the GUI.
	host := newHost(nil)
	defer host.shutdown(context.Background())
	title := appOptions(host).Title
	if !strings.Contains(title, "MuxRay "+buildinfo.Version+" ") {
		t.Fatalf("desktop title does not identify this build: %q", title)
	}
}

func TestDesktopTitleMatchesStartupLanguage(t *testing.T) {
	for _, tc := range []struct{ env, title string }{
		{"zh-CN", "码流透镜"},
		{"en-US", "FLV Inspector"},
	} {
		t.Setenv(locale.EnvKey, tc.env)
		host := newHost(nil)
		host.native.language = locale.Detect()
		if language := host.native.GetLocale(); language != tc.env || !strings.HasSuffix(appOptions(host).Title, " · "+tc.title) {
			t.Fatalf("language %q with title %q for %q", language, appOptions(host).Title, tc.env)
		}
		host.shutdown(context.Background())
	}
}
