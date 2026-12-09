package locale

import (
	"testing"

	"golang.org/x/sys/windows"
)

func TestPreferredLanguage(t *testing.T) {
	for _, tc := range []struct {
		name      string
		languages []string
		want      Language
	}{
		{"empty preferences", nil, ""},
		{"unsupported preferences", []string{"ja-JP", "de-DE"}, ""},
		{"first supported English", []string{"ja-JP", "en-GB", "zh-CN"}, English},
		{"first supported Chinese", []string{"zh-Hans-CN", "en-US"}, Chinese},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := preferredLanguage(tc.languages); got != tc.want {
				t.Errorf("preferredLanguage(%v) = %q, want %q", tc.languages, got, tc.want)
			}
		})
	}
}

func TestDetectUsesWindowsPreferencesWhenOverrideIsUnsupported(t *testing.T) {
	t.Setenv(EnvKey, "de-DE")
	languages, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME)
	var want Language
	if err == nil {
		want = preferredLanguage(languages)
	}
	if want == "" {
		want = Chinese
	}
	if got := Detect(); got != want {
		t.Errorf("Detect() = %q, want %q from Windows preferences or the default", got, want)
	}
}
