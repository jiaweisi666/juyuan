## 聚元 0.1.2

这是聚元 `0.1.1` 发布后的稳定性修复版本。

### 修复

- 修复“账号管理 → 登录导入”返回 404 的问题。
- 将有界面的底座接口 `/api/browser/open-url` 与 `/api/browser/read-cookies` 正式纳入固定补丁，确保 GitHub Actions 构建的 Sidecar 与本地开发环境一致。
- 显式设置 Windows 系统托盘图标，修复托盘溢出菜单中图标空白的问题。
- 放大应用图标主体，使任务栏、开始菜单和托盘中的图标更接近系统应用的视觉尺寸。
- 发布工作流增加底座路由回归检查，避免接口只在本地工作树存在而漏入安装包。

### 安装与升级

- 已安装 `0.1.1` 的桌面版可在正式发布 `0.1.2` 后，从“设置 → 软件更新”检查并安装更新。
- 也可以从本 Release 下载 `juyuan_0.1.2_x64_zh-CN.msi` 手动升级。
- 升级不会删除 `%LOCALAPPDATA%\Juyuan` 中的数据库、`secret.key`、API Key、账号配置或浏览器登录态。

### 重要说明

- 当前仍未配置 Authenticode 代码签名证书，Windows 可能显示“未知发布者”或 SmartScreen 提示。
- 应用内更新包继续使用 Tauri Ed25519/minisign 签名校验。
- 管理界面使用 Tauri WebView2；DeepSeek 网页自动化仍使用独立的受控 Edge 或 Chrome。
- 本项目使用 AGPL-3.0，第三方底座固定于 `29d9685` 并应用本仓库补丁。
