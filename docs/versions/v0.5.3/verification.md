# FearDesk v0.5.3 验证与发布说明（Verification & Release）

- **版本**：`v0.5.3`
- **发布日期**：`2026-12-02`
- **分支 / 标签**：`feardeskreview` / `v0.5.3`

## 1. 自动化检查与单测

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npx tsc --noEmit` | **PASS**（0 错误） |
| ESLint 检查 | `npx eslint components/monthly-diagnosis-panel.tsx components/review-desk.tsx lib/releases.ts` | **PASS**（0 错误、0 警告） |
| 复盘账本 Python 单元测试 | `npm run test:review` | **PASS**（92/92 OK） |
| 富途实盘只读同步实测 | `POST /api/review/v1/live/broker/sync`（`2026-11` US） | **PASS**（成功入库 139 条美股成交 + 139 条完整费用，二次拉取幂等去重 139 条、0 冲突） |

## 2. 浏览器端到端 QA（1440×900 & 390×844）

| 验收项 | 结果 | 关键证据 |
| --- | --- | --- |
| 1. `/review?tab=monthly` 加载 | **PASS** | HTTP 200，0 Console Errors，0 失败请求 |
| 2. 左侧 4 个复盘子菜单 | **PASS** | `交易档案与复盘`、`损益与日历`、`月度整体复盘`（高亮）、`富途同步与导入` 完整展开 |
| 3. 全月份快选条 | **PASS** | 完整渲染 `2026-12` 至 `2026-01` 共 12 个可点击月份并带绿点状态 |
| 4. 点选月份原地出数 | **PASS** | 点 `2026-11` 原地出 `139 笔`（期权 135 · 正股 4）；点 `2026-08` 原地出 `141 笔`（期权 102 · 正股 39） |
| 5. 子菜单跨面板切换 | **PASS** | 点击左侧 `富途同步与导入` 正常切换面板且高亮同步 |
| 6. 手机端（390×844） | **PASS** | 零水平溢出（`scrollWidth === 390`），抽屉菜单完整展示 4 个复盘子菜单 |
