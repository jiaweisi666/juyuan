# 聚元 Tauri 桌面版

## 当前形态

桌面版由 Tauri 2 主进程、React/WebView2 界面、Juyuan Gateway Sidecar 和
universal-web-api Sidecar 组成。管理界面不再调用系统默认浏览器。

网页自动化仍使用独立的受控 Edge/Chrome。这与管理界面的 WebView2 是两个不同浏览器进程。

## 构建机要求

- Windows 10/11 x64
- Node.js 18+
- Python 3.10+
- Visual Studio 2022 Build Tools，包含 MSVC x64 C++ 工具和 Windows SDK
- Rust stable `x86_64-pc-windows-msvc`
- WebView2 Runtime

本机工具链安装在：

```text
D:\APP\Microsoft Visual Studio\2022\BuildTools
D:\APP\Rust\cargo
D:\APP\Rust\rustup
```

Cargo 镜像位于 `D:\APP\Rust\cargo\config.toml`。Rust MSVC 编译通过最小链接程序验证。

## 开发运行

先构建两个 Sidecar：

```powershell
.\scripts\build-sidecars.ps1
```

然后启动 Tauri：

```powershell
.\frontend\node_modules\.bin\tauri.cmd dev
```

该命令需要在项目根目录执行，以便 Tauri CLI 找到 `src-tauri`。

开发模式仍可单独使用原浏览器界面：

```powershell
cd frontend
npm run dev
```

## 构建安装包

发布构建必须提供 Tauri updater 签名凭据。CI 使用 Repository Secrets；本地脚本默认读取：

```text
%USERPROFILE%\.tauri\juyuan.key
%USERPROFILE%\.tauri\juyuan-key-password.dpapi
```

也可以通过 `TAURI_SIGNING_PRIVATE_KEY` 和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 环境变量
覆盖。私钥和密码不能提交到 Git，也不能写入日志。

```powershell
.\scripts\build-desktop.ps1
```

只重建 Tauri、不重建 Sidecar：

```powershell
.\scripts\build-desktop.ps1 -SkipSidecars
```

当前输出：

```text
src-tauri\target\release\bundle\msi\聚元_0.2.0_x64_zh-CN.msi
```

MSI 使用代码页 936 的 zh-CN 本地化配置，并内嵌 WebView2 离线安装程序。
安装到 `Program Files` 需要管理员权限。

开启 `createUpdaterArtifacts` 后，构建同时生成 updater 签名。签名公钥固定在
`src-tauri\tauri.conf.json`，更新端点指向：

```text
https://github.com/jiaweisi666/juyuan/releases/latest/download/latest.json
```

正式发布由 `.github/workflows/release.yml` 完成。工作流只接受位于 `origin/main` 中的
版本 Tag，先验证所有版本号与 Tag 一致，再从固定上游提交重建两个 Sidecar，并创建
Draft Release。

## 启动与进程管理

1. Tauri 获取单实例锁。
2. 分配三个动态回环端口：Gateway、底座、CDP。
3. 启动受控 Edge。
4. 启动 universal-web-api Sidecar，等待其 `/health` 返回 200。
5. 启动 Juyuan Gateway Sidecar，等待其 `/health` 返回 200。
6. 将动态 API 地址和本次运行的管理令牌注入 React。
7. 显示主窗口。

两个 Sidecar 和受控浏览器会加入 Windows Job Object。正常退出时先请求 Sidecar
通过受保护的 `/__desktop/shutdown` 自主停止，超时后由 Job Object 回收剩余进程树。

关闭主窗口只会隐藏到托盘；托盘菜单提供显示、隐藏和退出。

应用内更新先下载并验证签名，随后才停止后台服务。安装前会调用同一关闭流程并显式终止
Job Object，确保 MSI 替换文件时不受 Sidecar 或受控浏览器占用；Windows 安装器成功启动
后会重启聚元。若安装器启动失败，界面提供“重启聚元恢复服务”入口。

## 用户数据

默认用户目录：

```text
%LOCALAPPDATA%\Juyuan\
├─ data\               # SQLite、accounts.json、secret.key
├─ runtime\            # universal-web-api 可写配置和临时资源
├─ browser-profile\    # 受控浏览器登录态
└─ logs\               # 桌面主进程及两个 Sidecar 日志
```

程序安装目录不保存用户数据库。

首次桌面启动会寻找旧版的 `backend/data` 和
`vendor/universal-web-api/chrome_profile`，以复制方式迁移，不删除旧目录。

如果旧项目不在可自动发现的目录，可在首次启动前设置：

```powershell
$env:JUYUAN_LEGACY_DATA_DIR = "D:\old-juyuan\backend\data"
$env:JUYUAN_LEGACY_BROWSER_PROFILE = "D:\old-juyuan\vendor\universal-web-api\chrome_profile"
```

迁移条件：

- 目标 SQLite/账号数据已存在时不会覆盖。
- 目标浏览器 profile 已存在时不会覆盖。
- 旧目录始终只读复制。

## 已知边界

- 管理界面使用 Tauri WebView2；网页自动化仍需要系统 Edge 或 Chrome。
- MSI 为当前正式安装包格式。NSIS 工具插件被本机 Defender 阻止，因此未继续使用 NSIS。
- 尚未配置 Authenticode 代码签名证书，Windows 可能显示 SmartScreen 提示。
- GitHub Release 工作流默认创建 Draft，需要维护者核对后手动 Publish。
- `0.1.2 → 0.2.0` 的实际应用内升级需要在 `0.2.0` 正式发布后完成端到端实测。
- MSI 安装需要管理员权限；升级和卸载默认保留 `%LOCALAPPDATA%\Juyuan`。
