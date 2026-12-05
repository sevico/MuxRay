//go:build !windows

package locale

import (
	"os"
	"strings"
)

func systemLanguage() Language {
	for _, key := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if value := strings.TrimSpace(os.Getenv(key)); value != "" {
			return supported(value)
		}
	}
	return ""
}
