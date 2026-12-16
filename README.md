<div align="center">

<img src="docs/images/logo.png" width="108" alt="聚元 Logo" />

# 聚元 · AI 模型聚合网关

**本地运行 · 桌面化管理 · 将网页版模型能力转换为 OpenAI / Anthropic 兼容 API**

<br />

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-x64-0078D4?logo=windows&logoColor=white)
![License](https://img.shields.io/badge/License-AGPL--3.0-blue)

</div>

![聚元管理界面](docs/images/home.png)

> 截图展示现有 React 管理界面；Tauri 桌面版复用同一套界面，并通过 WebView2 独立窗口运行。

---

## 一、项目介绍

聚元是一个在本机运行的 AI 模型聚合网关。它通过受控浏览器使用网页端 DeepSeek，
再将网页对话能力转换为标准的 OpenAI / Anthropic 兼容接口，同时提供统一桌面管理界面。

第一次使用请先阅读 [聚元使用指南](docs/user-guide.md)。

当前 `0.2.0` 桌面产品化代码已经包含：

- Tauri 2 独立桌面窗口。
- React 19 + Vite 6 + Tailwind CSS 4 管理界面。
- FastAPI Juyuan Gateway。
- 独立的 `universal-web-api` 自动化底座。
- Gateway 与底座分别作为 Python Sidecar 运行。
- Windows x64 MSI 安装包构建链路。
- Tauri Updater 更新签名、应用内检查更新和 Draft Release 发布流程。

聚元不需要用户安装 Python、Node.js 或 Rust。Windows 安装包通过 GitHub Releases
分发；维护者发布 Draft Release 后，统一下载入口为：

[github.com/jiaweisi666/juyuan/releases/latest](https://github.com/jiaweisi666/juyuan/releases/latest)

---

## 二、核心功能

- **桌面窗口**：管理界面由 Tauri WebView2 显示，不调用系统默认浏览器。
- **统一对话**：在聚元窗口中使用 DeepSeek Chat、Reasoner 和联网模式。
- **OpenAI 兼容 API**：提供 `/v1/chat/completions` 和 `/v1/models`。
- **Anthropic 兼容 API**：提供 `/v1/messages`。
- **SSE 流式响应**：桌面对话和标准 API 均支持流式输出。
- **API Key 管理**：创建、禁用、删除和模型授权。
- **一键连接 DeepSeek**：一个按钮完成专用登录窗口打开、登录检测和账号保存。
- **新手指南**：应用内提供三步上手说明、双浏览器解释、API 接入和常见问题。
- **本地数据**：数据库、账号、密钥和浏览器登录态保存在本机用户目录。
- **动态端口**：桌面版每次启动自动选择空闲回环端口。
- **系统托盘**：关闭窗口只隐藏；托盘菜单可以显示、隐藏或彻底退出。
- **进程清理**：Windows Job Object 回收 Gateway、底座和受控浏览器进程树。
- **应用内更新**：设置页可检查、下载并安装经过签名校验的新版本。
- **安全停服**：安装更新前停止两个 Sidecar 和受控浏览器，避免文件占用和进程残留。
- **自动化发布**：GitHub Actions 从源码重建两个 Sidecar、前端、MSI 和更新清单。

尚未实现或尚未发布的能力包括：

- Authenticode 代码签名。
- 干净 Windows 虚拟机中的完整安装、升级与卸载回归。

---

## 三、Windows 桌面版

### 支持环境

- Windows 10 / Windows 11 x64。
- 管理界面使用 WebView2。
- 安装包包含 WebView2 x64 离线安装程序。
- DeepSeek 网页自动化需要本机 Edge 或 Chrome。

### 下载与安装

正式版本发布后，从
[GitHub Releases](https://github.com/jiaweisi666/juyuan/releases/latest)
下载最新 Windows x64 MSI：

```text
juyuan_0.2.0_x64_zh-CN.msi
```

同一 Release 还会提供：

- `juyuan_0.2.0_x64_zh-CN.msi.sig`：Tauri 更新包签名。
- `latest.json`：应用内更新清单。
- `juyuan_0.2.0_x64_zh-CN.msi.sha256`：MSI 完整性校验。

下载后可先核对 SHA256，再以管理员权限运行 MSI，完成 UAC 确认后从桌面快捷方式或
开始菜单启动。

> 当前尚未配置代码签名，Windows SmartScreen 可能显示未知发布者提示。
>
> Release 工作流默认创建 Draft Release。维护者核对资产和说明并手动 Publish 后，
> `releases/latest` 链接才会对普通用户生效。

### 应用内更新

打开左下角“设置 → 软件更新”：

1. 查看当前版本并点击“检查更新”。
2. 如有新版本，查看版本号与发布说明并确认下载。
3. 下载完成后，确认结束正在运行的对话或网页自动化任务。
4. 点击“安装并重启”。

安装前，聚元会停止 Gateway、`universal-web-api` 和受控浏览器，并确认 Job Object 中的
相关进程退出。Windows 使用 MSI passive 模式显示安装进度，并在成功安装后重启应用。
更新包必须通过 Tauri 公钥签名校验；网络错误或签名失败不会覆盖当前版本或用户数据。

### 第一次使用

1. 启动“聚元”桌面应用。
2. 点击左侧“连接”，再点击“连接 DeepSeek”。
3. 在新打开的专用 Edge 窗口登录 DeepSeek。回到聚元后会自动保存，不需要手工复制 Cookie。
4. 可直接使用“对话”；需要给 Trae、Cursor 等应用使用时，再到“API”页面创建密钥并复制接口地址。
5. 关闭主窗口后应用继续在系统托盘运行；需要彻底停止时，右键托盘选择“退出聚元”。

左下角“指南”随时可以重新打开完整的新手说明。详细图文步骤也保存在
[docs/user-guide.md](docs/user-guide.md)。

### 两种浏览器的区别

聚元桌面版包含两个不同的浏览器概念：

| 用途 | 实现 |
| --- | --- |
| 聚元管理界面 | Tauri WebView2 独立窗口 |
| DeepSeek 网页自动化 | 独立的受控 Edge/Chrome 进程 |

管理页面不再通过外部浏览器打开，但网页自动化底座仍然必须使用受控 Chromium。

---

## 四、用户数据

桌面版默认数据目录：

```text
%LOCALAPPDATA%\Juyuan
├─ data\               # SQLite、账号、路由配置和 secret.key
├─ runtime\            # universal-web-api 可写运行配置
├─ browser-profile\    # 受控浏览器登录状态
└─ logs\               # 桌面主进程和两个 Sidecar 日志
```

程序安装目录只保存程序和静态资源，不保存用户数据库。

首次桌面版启动会尝试从旧版项目的以下位置复制数据：

```text
backend\data
vendor\universal-web-api\chrome_profile
```

迁移采用复制方式，不删除旧目录；目标已存在时不会覆盖。

如果旧项目不在自动发现范围，可在首次启动前设置：

```powershell
$env:JUYUAN_LEGACY_DATA_DIR = "D:\old-juyuan\backend\data"
$env:JUYUAN_LEGACY_BROWSER_PROFILE = "D:\old-juyuan\vendor\universal-web-api\chrome_profile"
```

安全注意事项：

- 不要上传 `backend\.env`、`%LOCALAPPDATA%\Juyuan`、Cookie、API Key、数据库或 `secret.key`。
- 服务默认只监听 `127.0.0.1`。
- 不建议将 Gateway、底座或 CDP 端口直接暴露到公网。
- 升级和卸载不会主动删除 `%LOCALAPPDATA%\Juyuan`。
- 应用更新不会写入或删除 `%LOCALAPPDATA%\Juyuan`。
- 备份用户数据时应同时保存 `gateway.db`、WAL/SHM 文件和 `secret.key`。

---

## 五、开发者环境

### 构建工具

- Windows 10/11 x64。
- Python 3.10+；本地和 CI 已验证 Python 3.14 x64。
- Node.js 18+ 和 npm；本地和 CI 已验证 Node.js 24。
- Rust stable，目标为 `x86_64-pc-windows-msvc`。
- Visual Studio 2022 Build Tools，包含 MSVC x64 C++ 工具和 Windows SDK。
- WebView2 Runtime。

Tauri CLI 作为前端开发依赖安装，不需要全局安装：

```text
@tauri-apps/cli
```

### 1. 克隆项目

```powershell
git clone https://github.com/jiaweisi666/juyuan.git
cd juyuan
```

### 2. 克隆并修补自动化底座

```powershell
git clone https://github.com/lumingya/universal-web-api.git vendor/universal-web-api
git -C vendor/universal-web-api checkout 29d9685
git -C vendor/universal-web-api apply ../../patches/universal-web-api-juyuan.patch
```

### 3. 创建 Python 环境

Juyuan Gateway：

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -U pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-web.txt
backend\.venv\Scripts\python.exe -m pip install -r build-requirements.txt
```

universal-web-api：

```powershell
python -m venv vendor\universal-web-api\venv
vendor\universal-web-api\venv\Scripts\python.exe -m pip install -U pip
vendor\universal-web-api\venv\Scripts\python.exe -m pip install -r vendor\universal-web-api\requirements.txt
vendor\universal-web-api\venv\Scripts\python.exe -m pip install -r build-requirements.txt
```

### 4. 安装前端依赖

```powershell
cd frontend
npm ci
cd ..
```

### 5. 构建两个 Sidecar

```powershell
.\scripts\build-sidecars.ps1
```

该脚本会：

- 验证两个 Python 环境都安装了 PyInstaller。
- 应用 DrissionPage 补丁。
- 构建 `juyuan-gateway.exe`。
- 构建 `universal-web-api.exe`。
- 将目标三元组后缀的 Sidecar 放入 `src-tauri\binaries`。

### 6. Tauri 开发模式

```powershell
.\frontend\node_modules\.bin\tauri.cmd dev
```

请在项目根目录执行该命令。桌面开发模式会使用 `src-tauri\binaries` 中的两个 Sidecar。

### 7. Web 浏览器开发模式

浏览器开发模式仍然保留。先启动仅包含 Gateway 的开发服务：

```powershell
.\start.cmd
```

再启动 Vite：

```powershell
cd frontend
npm run dev
```

Web 开发模式默认代理到固定地址 `http://127.0.0.1:8300`。

### 8. 构建 MSI

发布构建必须提供 Tauri updater 私钥和密码。CI 从 Repository Secrets 注入：

```text
TAURI_SIGNING_PRIVATE_KEY
TAURI_SIGNING_PRIVATE_KEY_PASSWORD
```

本地构建默认从以下用户目录文件读取密钥名和 DPAPI 加密密码，文件内容不会输出或提交：

```text
%USERPROFILE%\.tauri\juyuan.key
%USERPROFILE%\.tauri\juyuan-key-password.dpapi
```

已经构建 Sidecar 后：

```powershell
.\scripts\build-desktop.ps1 -SkipSidecars
```

完整重建 Sidecar、前端和 MSI：

```powershell
.\scripts\build-desktop.ps1
```

输出目录：

```text
src-tauri\target\release\bundle\msi
```

构建会生成 MSI 与 `.msi.sig`；不会自动创建 GitHub Release。

### 9. GitHub Actions 发布

`.github/workflows/release.yml` 只处理 Windows x64，并支持：

- 推送形如 `v0.2.0` 的版本 Tag。
- 在 Actions 页面手动输入已有 Tag。

任务会验证 Tag 位于 `origin/main` 历史中、版本号一致、Tag 尚无 Release，然后从固定
上游提交重新构建两个 Sidecar、运行测试、生成 MSI 与签名、创建 Draft Release，并补传
MSI SHA256 文件。发布私钥只用于此受信任发布任务，不用于 Pull Request 构建。

更详细的构建机配置、动态端口、数据迁移和已知限制见：

[`docs/tauri-desktop.md`](docs/tauri-desktop.md)

---

## 六、项目结构

```text
juyuan_code/
├─ backend/                 # FastAPI Gateway
├─ frontend/                # React / Vite 管理界面
├─ desktop/                 # 两个 Python Sidecar 入口
├─ src-tauri/               # Tauri 2 / Rust 桌面壳
├─ scripts/                 # Sidecar 与 MSI 构建脚本
├─ docs/                    # 桌面版文档与产品图片
├─ patches/                 # universal-web-api 修补补丁
├─ .github/workflows/       # Windows x64 构建与 Draft Release 工作流
├─ build-requirements.txt   # Sidecar 构建依赖
├─ juyuan_launcher.py       # 旧版兼容启动器
└─ start.cmd / start.sh     # Web 浏览器开发启动入口
```

以下目录由本地构建生成，不提交到 Git：

```text
backend/data/
backend/.venv/
vendor/
frontend/node_modules/
frontend/dist/
src-tauri/target/
src-tauri/binaries/*.exe
dist-sidecars/
build/
```

---

## 七、旧版启动方式

以下方式仅用于兼容和调试，不再作为普通用户的主要入口：

```powershell
python juyuan_launcher.py
```

旧版启动器会使用固定端口并打开系统默认浏览器：

```text
Gateway: http://127.0.0.1:8300
底座:    http://127.0.0.1:8199
CDP:     http://127.0.0.1:9222
```

桌面版改为动态端口，不能假定仍然使用固定的 `8300`。

---

## 八、API 调用

### 获取实际桌面版地址

桌面版每次启动会分配空闲端口。打开左侧“API”，页面顶部会显示并允许复制当前 Gateway 地址：

```text
http://127.0.0.1:<实际端口>
```

标准 API Base URL：

```text
http://127.0.0.1:<实际端口>/v1
```

旧版浏览器启动方式仍使用 `127.0.0.1:8300`。

### OpenAI 兼容接口

先在“API”页面创建聚元 API Key，再调用：

```bash
curl http://127.0.0.1:<实际端口>/v1/chat/completions \
  -H "Authorization: Bearer <聚元 API Key>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-chat",
    "messages": [
      { "role": "user", "content": "你好，介绍一下你自己" }
    ],
    "stream": true
  }'
```

### Anthropic 兼容接口

```bash
curl http://127.0.0.1:<实际端口>/v1/messages \
  -H "x-api-key: <聚元 API Key>" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-chat",
    "max_tokens": 1024,
    "messages": [
      { "role": "user", "content": "回复 OK" }
    ]
  }'
```

第三方工具需要与聚元运行在同一台电脑上。若客户端不能自动发现动态端口，请每次启动后
从“API”页面复制当前 OpenAI 兼容 Base URL。

---

## 九、技术栈

| 层 | 技术 |
| --- | --- |
| 桌面应用 | Tauri 2 · Rust · WebView2 |
| 前端 | React 19 · Vite 6 · Tailwind CSS 4 |
| Gateway | FastAPI · Uvicorn · Pydantic · SQLite · SSE |
| 网页自动化 | `universal-web-api` · DrissionPage · CDP |
| Sidecar | PyInstaller onefile |
| Windows 安装包 | Tauri MSI / WiX 3.14 |

---

## 十、当前限制

- MSI 需要管理员权限安装。
- 尚未配置 Authenticode 代码签名。
- Windows 可能对未签名的 MSI 显示“未知发布者”或 SmartScreen 提示。
- GitHub Release 工作流默认生成 Draft，需要维护者核对后手动发布。
- `0.1.2 → 0.2.0` 的完整应用内升级流程需要在 `0.2.0` 正式发布后实测。
- 网页自动化仍需要受控 Edge/Chrome。
- 桌面版动态端口在每次启动后可能变化。
- 干净 Windows 虚拟机中的安装、升级和卸载回归仍需执行。

---

## 十一、致谢与许可

- 网页自动化底座：[`lumingya/universal-web-api`](https://github.com/lumingya/universal-web-api)
- 本项目基于该底座二次开发，感谢上游作者的开源工作。
- 聚元及所集成的 `universal-web-api` 使用 AGPL-3.0。分发安装包时应同时履行 AGPL
  对应的源代码提供义务，并保留第三方许可证和来源说明。
- Release 资产对应的源代码位于本仓库；自动化构建固定使用
  [`universal-web-api@29d9685`](https://github.com/lumingya/universal-web-api/tree/29d9685)
  并应用本仓库的 `patches/universal-web-api-juyuan.patch`。
- 本项目基于 AGPL-3.0 开源。使用者应自行承担违反目标网站条款、账号受限、数据丢失或
  其他直接或间接损失的责任；维护者不提供可用性或账号安全保证。

<div align="center">

**聚元汇智，通达四方。**

</div>
