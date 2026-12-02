# FearDesk v0.4.0 发布记录（Release）

- **版本**：`v0.4.0`
- **分支**：`feardeskreview`
- **发布日期**：`2026-12-02`
- **部署目标**：本机统一运行环境（`http://127.0.0.1:5191/`，`launchd` 服务 `cn.feardesk.local.server`）；未触碰旧信号站点与生产库。

## 变更摘要
1. **Flowbite Admin Dashboard 统一应用壳**：新增 `components/flowbite-shell.tsx` 与 `components/theme-provider.tsx`，全站 7 页（8 路由）统一采用 PC 固定顶栏 + 左侧可折叠侧边栏、手机顶栏 + 滑出抽屉菜单 + 底部安全区与 `≥44px` 交互热区。
2. **亮/暗双主题与科技蓝视觉体系**：`app/globals.css`、`app/review/review.css`、`app/rules/rules.css` 与 `components/monitor-desk.tsx` 全面接入语义变量与 Tailwind v4 `@custom-variant dark`，主色切换为科技蓝（`blue-600/700`），保留红涨绿跌金融语义。
3. **Capacitor 底座初始化**：新增根目录 `capacitor.config.json`（`appId: cn.feardesk.review`），预留后续原生 iOS / Android 打包能力。
4. **文档与质量闭环**：完整归档 `docs/versions/v0.4.0/`（PRD、技术方案、QA 验证与发布说明），全部 4 项浏览器 QA 缺陷修复并复测通过。
