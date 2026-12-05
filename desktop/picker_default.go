//go:build !windows || !pickerprocess

package main

import (
	"context"

	"github.com/sevico/muxray/desktop/internal/locale"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

func runPickerChild() (bool, int) { return false, 0 }

func openFileDialog(ctx context.Context, language locale.Language) (string, error) {
	labels := language.Dialogs()
	return runtime.OpenFileDialog(ctx, runtime.OpenDialogOptions{
		Title:   labels.OpenTitle,
		Filters: []runtime.FileFilter{{DisplayName: labels.OpenFilter, Pattern: "*.flv"}},
	})
}
