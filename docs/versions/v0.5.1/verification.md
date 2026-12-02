# FearDesk v0.5.1 验证报告（Verification）

- **版本**：`v0.5.1`
- **验证日期**：`2026-12-02`
- **验证环境**：本机 macOS `launchd` 常驻服务（`cn.feardesk.local.server`，Web `http://127.0.0.1:5191` + Python 私有复盘服务 `http://127.0.0.1:18761`）

## 1. 静态检查与单元测试

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npx tsc --noEmit` | **PASS**（0 错误） |
| ESLint 规范检查 | `npx eslint lib/monthly-review.ts components/futu-sync-panel.tsx components/monthly-diagnosis-panel.tsx lib/releases.ts components/review-desk.tsx` | **PASS**（0 错误、0 警告） |
| 复盘账本 Python 单元测试 | `npm run test:review` | **PASS**（92/92 测试通过：46 + 46 OK） |

## 2. 本机服务与只读接口实测

- 重启常驻服务：`launchctl kickstart -k gui/$(id -u)/cn.feardesk.local.server`
- 接口实测：`GET http://127.0.0.1:5191/api/review/v1/live/broker/doctor`
  - 返回 HTTP `200`：`{"data":{"python":"3.13.9","sdk_installed":true,"opend_reachable":false,"host":"127.0.0.1","port":11111,"account_permission":"UNVERIFIED"}}`
  - 验证白名单路由转发、Python 私有服务连接、`futu-api` SDK 检测及未开启 OpenD 时的真实状态回传均正常。

## 3. 浏览器端到端 QA（1440×900 & 390×844）

| 验收项 | 结果 | 关键证据 |
| --- | --- | --- |
| 1. 硬刷新与 5 标签精简 | **PASS** | HTTP 200，0 Console Errors，0 失败请求；导航栏恰好为 `开仓决策 · 期权向导`、`交易档案与复盘`、`损益与日历`、`月度整体复盘`、`富途同步与导入` 5 项，旧 `信号与标的` 与 `经验库` 标签计数均为 0 |
| 2. 「月度整体复盘」视图 | **PASS** | 顶部渲染 4 项核心 KPI 卡（期权/正股立案、成交、事前按信号立案率、平仓复盘率）与分策略战绩表，下方完整保留「定时月度报告与历史版本」卡片 |
| 3. 「富途同步与导入」视图 | **PASS** | 顶部渲染「富途 OpenD 本机只读同步」面板，准确展示 `futu-api Python SDK 已就绪`、`OpenD 127.0.0.1:11111 未检测到运行`、美股/港股选择与拉取步骤；原手工 JSON 导入默认折叠在 `<details>` 兜底区 |
| 4. 亮/暗双主题切换 | **PASS** | 亮色与暗色模式下卡片、文字、徽章及按钮对比度清晰，无白底白字或黑底黑字 |
| 5. 手机端（390×844）布局 | **PASS** | 两个新增视图页面级均无水平溢出（`scrollWidth <= innerWidth`），分策略表通过 `overflow-x-auto` 容器实现局部横向滚动 |

## 4. 验收结论

所有静态检查、92 项单元测试、本机 API 探针与浏览器端到端 QA 全部通过，满足 `v0.5.1` 发布条件。
