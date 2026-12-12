# MuxRay · FLV Inspector

[简体中文](README.zh-CN.md)

**Inspect FLV from the media overview down to individual tags, fields, and raw bytes.**

MuxRay helps audio and video developers inspect FLV container structure, timestamps, and codec
information. In the desktop app, you can view bitrate and GOP curves, find timestamp changes,
and jump from an observation to its details and raw bytes. MuxRay includes a Windows desktop app,
a CLI, and a pure Go parser. It opens source files read-only and analyzes media locally.

[Download the desktop app](https://github.com/sevico/MuxRay/releases/latest) ·
[User guide (Chinese)](docs/preview-guide.md) ·
[Worked example (Chinese)](docs/quick-start-example.md) ·
[CLI guide (Chinese)](docs/cli-guide.md) ·
[Report an issue](https://github.com/sevico/MuxRay/issues)

## Features

| Feature | What you can do |
| --- | --- |
| FLV structure | Inspect the header, tag index, payload boundaries, and structural diagnostics. Locate tags by type, DTS, or tag ID. |
| Codec details | Inspect AMF0 metadata, AAC configuration, AVC/H.264 SPS, PPS, NAL units, slice headers, and SEI messages, plus MP3 frame headers and side information. |
| Media overview and trends | View audio and video bitrates, GOPs based on FLV keyframe flags, tag sizes, and timestamp changes. |
| Batch search | Find DTS regressions, duplicate timestamps, and large gaps, along with H.264, MP3, and SEI observations. |
| Hex navigation | Jump from a field, diagnostic, or search result to the original bytes and bit range. |
| JSON export | Save the currently loaded analysis for review and sharing. |

## Download and get started

Download the Windows x64 portable ZIP from [GitHub Releases](https://github.com/sevico/MuxRay/releases/latest).

1. Make sure Microsoft Edge WebView2 Runtime is installed.
2. Verify the ZIP against `SHA256SUMS.txt` on the release page.
3. Extract the ZIP, run `MuxRay.exe`, and select **Open FLV file** (打开 FLV 文件).
4. After scanning, browse the overview, trends, or tags. Select a field to inspect its bytes in Hex.
   You can export the current diagnostics as JSON.

Build the CLI separately from source. [CLI build instructions](docs/cli-guide.md#构建与运行)

The desktop release targets Windows x64. You can build the Linux desktop app from source.
[Linux build instructions](desktop/README.md#linux-构建)

Starting with v0.2.1, MuxRay uses the first supported language in your Windows language
preferences. To choose English or Simplified Chinese for a session, set `MUXRAY_LANG` to
`en-US` or `zh-CN` before launching the app. [Language settings](docs/releases/v0.2.1.md#english)

## Analysis scope

MuxRay analyzes the structure and syntax of one local FLV file at a time. Large files use a bounded
index and batch searches, so check scan completeness and coverage when reading results.
Exports capture currently loaded results and may include metadata text and a limited range of raw
bytes. Review the export before sharing it. [Platform requirements and known issues](docs/preview-scope.md)

## Development

The parser uses Go. The desktop app uses Wails, React, and TypeScript.
The minimum Go version is specified in [go.mod](go.mod).

Run the following commands from the repository root.

```sh
go test ./...
go vet ./...
go run ./cmd/muxray inspect --pretty sample.flv
go run ./cmd/muxray summary --schema-version 3 --pretty sample.flv
```

The desktop app is a separate Go module. [Desktop development guide](desktop/README.md)

| Document | Contents |
| --- | --- |
| [Desktop user guide](docs/preview-guide.md) | Opening files, finding observations, inspecting details and Hex, and exporting JSON |
| [Worked example](docs/quick-start-example.md) | Follow a timestamp observation through details and JSON export with a generated sample |
| [CLI guide](docs/cli-guide.md) | `inspect`, `tags`, `summary`, `detail`, and versioned output |
| [JSON schemas](docs/schemas/README.md) | Machine-readable report and snapshot formats |
| [Architecture decisions](docs/decisions/README.md) | Parsing, indexing, file reads, and desktop interaction |
| [Developer tools](tools/README.md) | Sample validation, measurements, and regression tools |
| [Release tooling](tools/release/README.md) | Build identity, licensing, and checksum verification |
| [Release notes](docs/releases/v0.2.1.md#english) | v0.2.1 changes and runtime requirements |

For bug reports, include the MuxRay version, system environment, and steps to reproduce the issue.
If a media file is involved, include the smallest sample you can share publicly.
[GitHub Issues](https://github.com/sevico/MuxRay/issues)

## License

MuxRay is licensed under the MIT License. Third-party components use their respective licenses,
listed in `THIRD-PARTY-NOTICES.txt` and `license-inventory.json` in the release archive. [MIT License](LICENSE)
