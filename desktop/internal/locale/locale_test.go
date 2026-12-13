package locale

import "testing"

func TestDetectOverrideAndDialogLabels(t *testing.T) {
	for _, tc := range []struct {
		override string
		want     Language
		title    string
		dialogs  DialogLabels
	}{
		{" EN-gb ", English, "FLV Inspector", DialogLabels{
			OpenTitle: "Select FLV file", OpenFilter: "FLV files (*.flv)",
			SaveTitle: "Export diagnostic JSON", SaveFilter: "Diagnostic snapshot JSON (*.json)",
		}},
		{"zh_Hans_CN.UTF-8", Chinese, "码流透镜", DialogLabels{
			OpenTitle: "选择 FLV 文件", OpenFilter: "FLV 文件 (*.flv)",
			SaveTitle: "导出诊断快照 JSON", SaveFilter: "JSON 诊断快照 (*.json)",
		}},
	} {
		t.Run(string(tc.want), func(t *testing.T) {
			t.Setenv(EnvKey, tc.override)
			language := Detect()
			if language != tc.want {
				t.Fatalf("Detect() = %q, want %q", language, tc.want)
			}
			if title := language.Title(); title != tc.title {
				t.Errorf("Title() = %q, want %q", title, tc.title)
			}
			if dialogs := language.Dialogs(); dialogs != tc.dialogs {
				t.Errorf("Dialogs() = %+v, want %+v", dialogs, tc.dialogs)
			}
		})
	}
}
