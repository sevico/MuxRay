# 桌面发行包

## Windows x64

`candidate.py` 将生产构建、第三方通知采集、便携 ZIP、构建信息和 SHA-256 校验文件串成一条命令。默认生成候选格式，正式包使用 `--release-package`。两种格式都只生成本地附件。

### 准备与运行

需要 Windows x64、Git、PowerShell、Python 3.11+、仓库指定的 Go 工具链、Node.js 24 和 Wails CLI（当前为 `v2.14.0`）。先安装锁定的前端依赖：

```powershell
go install github.com/wailsapp/wails/v2/cmd/wails@v2.14.0
Push-Location desktop/frontend
npm ci --no-audit --no-fund
Pop-Location
```

准备并提交 `docs/releases/v<版本>.md`，第一行必须为 `# MuxRay v<版本>`。版本使用不带 `v` 前缀的 SemVer，例如 `0.2.0-dev`。说明文件应描述该版本的实际变更及使用限制；候选工具不推断发布资格。

在**干净 checkout** 的仓库根目录运行，提交号必须是该 checkout 的完整 SHA。输出必须是新目录，仓库内输出只能放在已被忽略的 `.cache/` 下：

```powershell
$releaseCommit = git rev-parse HEAD
python -B tools/release/candidate.py build --version 0.2.0-dev --commit $releaseCommit --output .cache/release-0.2.0-dev-run1
python -B tools/release/candidate.py verify --assets .cache/release-0.2.0-dev-run1/assets
```

正式发行时对同一入口添加 `--release-package` 并传入 `0.2.0` 一类的正式版本号，
生成 `MuxRay-v0.2.0-windows-x64.zip`。构建信息中的 `status: release` 表示 ZIP 格式；
验收和公开发布仍由发行流程完成。两种格式使用相同的解包和许可核验。

生产构建前、构建后和采集后均检查 HEAD 与工作区。未知版本、dirty 工作区、构建修改已跟踪文件、错误平台/tag、旧 EXE 的许可证库存、遗漏通知、越界路径和个人绝对路径都会使命令失败。失败目录保留用于排查；修复后换一个新输出目录，不覆盖证据。

生成绑定目录由 `.gitattributes` 固定为 LF，与 Wails 的输出一致，避免 Windows checkout 使用 CRLF 后产生仅换行转换导致的 dirty 状态。此规则不忽略绑定文件，也不放宽源码检查；失败信息会列出最多 20 项相对路径，方便定位真正的构建改动。

许可证和源文本按 UTF-8 显式读取。Actions 构建步骤将 Python 的默认编码警告提升为错误，使依赖系统区域设置的文本读写立即失败，避免本地 UTF-8 环境掩盖英文 Windows 上的编码错误。

`assets/` 中只有候选 ZIP、`BUILD-INFO.json` 和 `SHA256SUMS.txt`。ZIP 包含桌面 EXE、MIT 许可证、使用说明、该版本说明、构建身份、第三方通知、许可证库存及原始通知副本。不分发 CLI、WebView2 Runtime、安装器或本地媒体。程序需要预装 Microsoft Edge WebView2 Runtime。

其余 `build.log`、`license-audit/`、中间 EXE 和校验收据是本地证据，可能包含机器路径，**不要将整个输出目录上传**。公开附件使用固定白名单；ZIP 会在临时目录实际解压，并逐项核对大小、SHA-256、许可副本及清单引用。

### 许可证采集边界

每次从刚构建的 EXE 执行 `go version -m`，核对 Windows 生产 tag、Go 版本和实际链接模块；重新生成当前 production Go 包图和前端 bundle 模块图。前端 chunk 完整字节必须存在于该 EXE 中，库存记录该 EXE 的 SHA-256，不能把仓库中另一份候选清单当作当前许可证据。

`collect_notices.py` 延续首版实际二进制许可审查，包括 Go 标准库源内通知、Wails vendored 组件、内嵌 JS runtime、WebView2 Go loader、React/scheduler、Vite polyfill 和 Unicode 数据通知。`Unicode-LICENSE.txt` 是首次发行核对并保留的 Unicode License V3 原文，来源为 [Unicode 官方许可](https://www.unicode.org/license.txt)，保留原版权年份。

当前摘录规则已经审查的依赖为 Go `1.27.5`、Wails `v2.14.0`、go-webview2 `v1.0.22`、uniseg `v0.4.7`；升级这些依赖时工具会失败，需复核源内许可与数据版本后更新规则。出现新的前端运行时依赖、未知模块许可、缺少源文件或嵌入内容变化也会失败。此约束有意保留，避免泛化采集器静默漏掉通知。Wails runtime 的许可元数据差异继续保存在库存中供发行者复核，不能把库存视为法律背书。

`license-inventory.json` 是逐文件可核验的归属证据；合并通知必须覆盖每份原文。采集脚本拒绝 `python -O`，入口会清除 `PYTHONOPTIMIZE`，不允许跳过这些核对。

### 验证与发布流程

```powershell
python -B -m unittest discover -s tools/release -p 'test_*.py' -v
```

测试覆盖源身份、dirty/untracked 文件、SemVer、平台/tag、EXE 与许可清单错配、缺少许可、许可被修改、路径越界、私有路径、虚假验证状态、额外 ZIP 文件、校验和以及正常打包/解压。测试只生成临时假 EXE；真实生产候选的成功需要执行上面的完整命令。

`BUILD-INFO.json` 中 CI、原生验收和安全扫描固定记录 `not-run-by-this-tool`。版本字段来自本次构建传入的 linker 参数，实际窗口/导出 JSON 版本仍需原生验收。文件校验说明字节一致，不能替代来源信任或代码签名，也不证明 EXE 没有缺陷。

GitHub Actions 的 **Release candidate** 工作流只支持手动启动，输入版本与完整提交号。
勾选 `release_package` 可生成正式 ZIP 格式。工作流仅上传 `assets/` 为 Actions Artifact，
权限为 `contents: read`。下载后可运行 `verify` 复核。

正式发行前，发行者应将该 SHA 的 CI、安全扫描及**这个 EXE SHA-256** 的原生验收分别核对，审核版本说明和许可，再显式决定发布。不要把“candidate 构建成功”改写成“全部门禁通过”，也不要用新附件覆盖已发布版本。

## Linux 和 macOS 候选包

在 **Release candidate** 工作流中将 `platforms` 设为 `linux-macos`，输入版本和源码的完整提交 SHA，保持 `release_package` 关闭。选择已包含此工作流和打包脚本的分支，提交号使用该分支的 HEAD。默认的 `windows` 选项仍支持 Windows 正式包。

工作流在三个原生 runner 上分别构建、解压和启动程序。每个目标的 ZIP、`BUILD-INFO-<target>.json` 和 `SHA256SUMS-<target>.txt` 保存在该次运行的 **Artifacts** 下，保留 14 天。工作流不会创建 GitHub Release 或修改现有附件。

| 目标 | ZIP 内容 | 运行条件 |
| --- | --- | --- |
| `linux-x64` | `MuxRay` 便携程序 | Ubuntu 24.04 x64，安装 `libgtk-3-0t64` 和 `libwebkit2gtk-4.1-0` |
| `macos-arm64` | `MuxRay.app` | Apple Silicon，构建使用 macOS 15 |
| `macos-x64` | `MuxRay.app` | Intel，构建使用 macOS 15 |

Linux 会检查动态库，分别用中英文界面执行打开和保存的取消与成功路径、诊断、Tag 详情、Hex、快照版本、文件释放和退出。两个 Mac 目标各自在对应架构核对签名、启动包内程序、确认窗口可见并请求正常退出。Mac 启动检查不覆盖文件交互。

macOS 候选包使用临时签名（ad hoc），仅供测试。面向普通用户分发前，需准备 Developer ID Application 身份，使用 Hardened Runtime 和安全时间戳对实际应用签名，按 [Apple 公证流程](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) 提交并装订公证票据。签名会改变二进制，正式包须按最终文件重做许可清单、校验和与原生验收。勿将候选 ZIP 改名作为正式包。

本机构建需要与目标匹配的系统及 CPU、Go、Node.js 24、Python 3.11+ 和 Wails CLI v2.14.0。Linux 还需安装 `build-essential`、`pkg-config`、`libgtk-3-dev` 和 `libwebkit2gtk-4.1-dev`，macOS 需要 Xcode 命令行工具。构建 Apple Silicon 包时，先提交源码改动，再在仓库根目录运行以下命令。

```bash
go install github.com/wailsapp/wails/v2/cmd/wails@v2.14.0
target=macos-arm64
version=0.2.2-rc.1
commit=$(git rev-parse HEAD)
python3 -B tools/release/unix_candidate.py build --target "$target" --version "$version" \
  --commit "$commit" --output ".cache/candidate-$target"
python3 -B tools/release/unix_candidate.py verify --target "$target" --version "$version" \
  --commit "$commit" --assets ".cache/candidate-$target/assets"
```

从 Actions 下载时先解压外层 Artifact，在 `--assets` 指定只含该目标三个附件的目录。`--commit` 和 `--version` 可绑定预期提交和版本。验证需要 Python 3.11+ 和 Go，在其他系统也可检查包内清单、平台、指令集、可执行位、应用元数据及第三方许可。签名有效性仅在 macOS 上使用 `codesign` 检查。
