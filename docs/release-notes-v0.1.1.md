## 聚元 0.1.1

这是聚元首个集成 Tauri 自动更新与 GitHub Actions 发布流程的 Windows x64 版本。

### 新增

- 设置页增加当前版本、检查更新、下载进度、安装与重启入口。
- Tauri Updater 官方插件与 Ed25519 更新签名校验。
- Windows MSI passive 安装模式。
- 更新前安全停止 Juyuan Gateway、universal-web-api 和受控浏览器。
- GitHub Actions 从源代码独立构建两个 Python Sidecar、React 前端和 MSI。
- Draft Release 自动上传 MSI、`.msi.sig`、`latest.json` 和 SHA256 校验文件。

### 安装

1. 在 Release 资产中下载 `juyuan_0.1.1_x64_zh-CN.msi`。
2. 核对同一 Release 中的 `.sha256` 文件。
3. 运行 MSI 并按提示完成安装。
4. 启动聚元后，可从“设置 → 软件更新”检查后续版本。

### 数据兼容

升级不会删除 `%LOCALAPPDATA%\Juyuan`。数据库、`secret.key`、API Key、账号配置和受控浏览器登录态继续保存在该用户数据目录。

### 重要说明

- 当前没有 Authenticode 代码签名证书，Windows 可能显示“未知发布者”或 SmartScreen 提示。
- 更新包签名与 Authenticode 是两种不同的签名：前者用于验证应用内更新包，后者用于标识 Windows 发布者。
- 管理界面使用 Tauri WebView2；DeepSeek 网页自动化仍需要系统 Edge 或 Chrome。
- MSI 需要管理员权限安装。
- 本次发布暂不包含 macOS、Linux、自动合并到 main 或代码签名证书。

### 开源许可

本项目使用 AGPL-3.0。安装包包含 `universal-web-api` 二次开发代码，对应源代码可从本仓库和固定上游版本 `29d9685` 获取。
