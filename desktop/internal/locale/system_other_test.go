//go:build !windows

package locale

import "testing"

func TestDetect(t *testing.T) {
	for _, test := range []struct {
		name, override, all, messages, lang string
		want                                Language
	}{
		{"override", "en-US", "zh_CN.UTF-8", "", "", English},
		{"LC_ALL first", "", "zh_CN.UTF-8", "en_US.UTF-8", "en_US.UTF-8", Chinese},
		{"LC_MESSAGES first", "", "", "en_GB.UTF-8", "zh_CN.UTF-8", English},
		{"LANG", "", "", "", "en_US.UTF-8", English},
		{"invalid override", "de-DE", "", "", "en_US.UTF-8", English},
		{"unsupported system locale", "", "C.UTF-8", "", "en_US.UTF-8", Chinese},
		{"unset", "", "", "", "", Chinese},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv(EnvKey, test.override)
			t.Setenv("LC_ALL", test.all)
			t.Setenv("LC_MESSAGES", test.messages)
			t.Setenv("LANG", test.lang)
			if got := Detect(); got != test.want {
				t.Fatalf("Detect() = %q, want %q", got, test.want)
			}
		})
	}
}
