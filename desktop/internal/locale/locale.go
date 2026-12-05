package locale

import (
	"os"
	"strings"
)

type Language string

const (
	EnvKey           = "MUXRAY_LANG"
	Chinese Language = "zh-CN"
	English Language = "en-US"
)

// Detect chooses the display language for a new desktop process.
func Detect() Language {
	if language := supported(os.Getenv(EnvKey)); language != "" {
		return language
	}
	if language := systemLanguage(); language != "" {
		return language
	}
	return Chinese
}

func supported(value string) Language {
	value = strings.TrimSpace(value)
	if end := strings.IndexAny(value, "-_.@"); end >= 0 {
		value = value[:end]
	}
	switch strings.ToLower(value) {
	case "zh":
		return Chinese
	case "en":
		return English
	default:
		return ""
	}
}

func (l Language) Title() string {
	if l == English {
		return "FLV Inspector"
	}
	return "码流透镜"
}

type DialogLabels struct {
	OpenTitle, OpenFilter string
	SaveTitle, SaveFilter string
}

func (l Language) Dialogs() DialogLabels {
	if l == English {
		return DialogLabels{"Select FLV file", "FLV files (*.flv)", "Export diagnostic JSON", "Diagnostic snapshot JSON (*.json)"}
	}
	return DialogLabels{"选择 FLV 文件", "FLV 文件 (*.flv)", "导出诊断快照 JSON", "JSON 诊断快照 (*.json)"}
}
