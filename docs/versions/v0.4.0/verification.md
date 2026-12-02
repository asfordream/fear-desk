# FearDesk v0.4.0 QA 验证报告（Verification）

- **版本**：`v0.4.0`
- **日期**：`2026-12-02`
- **验收环境**：本机 `http://127.0.0.1:5191/`（Web）+ `http://127.0.0.1:18761/`（私人核算后台），`launchd` 开机自启在线

## 1. 静态检查与单元测试
- `npx tsc --noEmit`：**PASS**（0 errors）
- `npx eslint components/theme-provider.tsx components/flowbite-shell.tsx components/monitor-desk.tsx app/layout.tsx lib/releases.ts`：**PASS**（0 errors, 0 warnings）
- `npm run test:review`：**PASS**（92/92 Python 单测全部通过：46 + 46）

## 2. 浏览器全站实机验收（PC 1440×900 + 手机 390×844 + 亮/暗双主题）
- **7 路由全绿（HTTP 200，0 Console Errors，无重复旧 `.topbar`）**：
  - `/`、`/stocks/NVDA`、`/review`、`/reports`、`/rules`、`/monitor`、`/updates`（确认显示 `v0.4.0`）
- **交互验收**：
  - PC 端侧边栏折叠/展开（`240px ↔ 72px`）正常；
  - 亮/暗双主题切换（`html.dark`）全站实时生效；
  - 手机端（`390×844`）汉堡菜单打开/关闭左侧抽屉导航正常，零横向溢出（`deltaX = 0`）。

## 3. QA 发现与修复闭环（4/4 清零）
1. `/reports` 暗色模式机器人条目白底白字（内联 `background:'#f6f9f7'`）→ 替换为 `var(--desk-soft)`，复测通过。
2. `/rules` 在 1440×900 下宽表导致 `<main>` 向左侵入侧栏 → `FlowbiteShell` 增加 `min-w-0 overflow-x-clip`、`rules.css` 限制 `max-width: 100%`，复测 `<main>` 对齐 `x = 240` 无遮挡。
3. `/` 情绪分布按钮被默认 `.workspace button` 权重覆盖 → 改为 `:where(.workspace, .review-workspace) button` 零权重基础层，复测亮/暗与 390px 均恢复清晰无重叠。
4. `/monitor` 在 390×844 下长 URL 挤出状态徽章 → 左侧容器加 `min-w-0` + `break-all`，复测徽章位于卡片内且 `deltaX = 0`。
