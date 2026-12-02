# FearDesk v0.4.0 PRD：Flowbite Admin Dashboard 全站亮/暗双主题重构与 Capacitor 底座

- **版本**：`v0.4.0`
- **分支**：`feardeskreview`
- **日期**：`2026-12-02`
- **状态**：已确认范围，开发中

## 1. 背景与目标
当前 FearDesk 本地 Web（`http://127.0.0.1:5191/`）存在以下体验与维护痛点：
1. 7 个核心页面各自重复渲染 `<header className="topbar">`，窄屏易拥挤，且无统一侧边栏/手机抽屉导航；
2. 视觉风格分裂：旧业务页沿用墨绿手写 CSS，`/monitor` 使用浅灰 Tailwind 风格，且全站不支持暗色模式（Dark Mode）；
3. 尚未对齐全局前端统一样式规范（Flowbite Admin Dashboard + 亮/暗双主题 + 手机端 44px 热区 + Capacitor 底座预留）。

本版本目标是在**零破坏现有行情、D1 数据库、18761 私人核算、19 条观察规则与内置 12:00 收盘日报调度**的前提下，完成全站统一 Flowbite Admin Dashboard 视觉与布局升级，并初始化 Capacitor 底座配置。

## 2. 覆盖范围（已拍板）
1. **全站 7 页（8 个路由）统一升级**：
   - `/`（市场总览）
   - `/stocks/[symbol]`（个股详情）
   - `/review`（复盘总览）
   - `/reports` & `/reports/[id]`（收盘日报与历史详情）
   - `/rules`（交易规则与观察）
   - `/monitor`（服务与系统监控台）
   - `/updates`（版本与需求）
2. **统一 Flowbite Admin Dashboard 布局与主题**：
   - **PC 端（≥1024px）**：固定顶部导航栏（高度 64px，含侧边栏折叠、页面标题、亮/暗主题切换、本机状态标识）+ 左侧可折叠侧边栏（展开 240px / 折叠 72px，含全部 6 个主入口与版本号）+ 主内容区卡片栅格。
   - **手机端（<1024px / H5 / Capacitor）**：固定顶部导航栏 + 左侧滑出抽屉式菜单 + 单列卡片堆叠 + 底部安全区（`env(safe-area-inset-bottom)`）+ 交互热区 `≥44px`。
   - **视觉与主题**：`next-themes` 驱动亮/暗双主题一键切换并持久化；主色采用经典科技蓝（`blue-600` `#2563eb` / `blue-700` `#1d4ed8`），亮色 `gray-50` 底 + 纯白边框卡片，暗色 `gray-900` 底 + `gray-800` 卡片，统一 `rounded-lg` 圆角；投研数据保留中国**红涨绿跌**语义。
3. **Capacitor 原生打包底座初始化**：
   - 参照 A 股工作台 `v1.7.0`，创建 `capacitor.config.json` 与说明，预留后续 iOS / Android 打包配置。

## 3. 非目标（边界）
- 不修改 D1 数据库结构、私人复盘账本核算逻辑、富途只读连接及飞书推送协议；
- 不部署到原 FearDesk 生产站点，不修改生产数据库；
- 本轮不执行 Xcode / Android Studio 原生编译上架。

## 4. 验收标准
- [ ] `npx tsc --noEmit` 0 errors，`npx eslint` 修改文件 0 errors；
- [ ] `npm run test:review` 92 项 Python 单测 100% 通过；
- [ ] 7 页在 PC（1440×900）和手机（390×844）视口下均无横向溢出、无重复顶栏、无控制台报错；
- [ ] 亮色/暗色主题切换在全部 7 页实时生效且刷新持久化，核心文字与数据卡片对比度清晰；
- [ ] `capacitor.config.json` 配置有效且不影响本地 `5191` / `18761` 与 `launchd` 自启运行。
