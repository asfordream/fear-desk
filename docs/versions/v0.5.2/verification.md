# FearDesk v0.5.2 验证报告（Verification）

- **版本**：`v0.5.2`
- **验证日期**：`2026-12-02`
- **验证环境**：本机 macOS `launchd` 常驻服务（`cn.feardesk.local.server`，Web `http://127.0.0.1:5191` + Python 私有复盘服务 `http://127.0.0.1:18761`）

## 1. 静态检查与单元测试

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npx tsc --noEmit` | **PASS**（0 错误） |
| ESLint 规范检查（新增/改动文件） | `npx eslint app/advisor/page.tsx components/advisor-desk.tsx components/review-desk.tsx lib/releases.ts` | **PASS**（0 错误、0 警告） |
| 复盘账本 Python 单元测试 | `npm run test:review` | **PASS**（92/92 测试通过：46 + 46 OK） |
| 新路由存活探针 | `curl -s -o /dev/null -w "HTTP %{http_code}" http://127.0.0.1:5191/advisor` | **PASS**（HTTP 200） |

## 2. 浏览器端到端 QA（1440×900 & 390×844）

| 验收项 | 结果 | 关键证据 |
| --- | --- | --- |
| 1. `/advisor` 独立开仓决策页 | **PASS** | HTTP 200，0 Console Errors，0 失败请求；左侧导航恰好 7 项且顺序为 `市场总览`、`开仓决策`（高亮）、`复盘总览`、`收盘日报`、`交易规则与观察`、`系统监控`、`版本与需求`；首屏无月份/账户/币种/市场查账筛选栏与 OpenD 状态条 |
| 2. `/review` 复盘总览精简为 4 标签 | **PASS** | 点击左侧「复盘总览」正常跳转，0 Console Errors；右上角提供 `+ 去开仓决策` 按钮，标签栏精简为恰好 4 项：`交易档案与复盘`（默认高亮）、`损益与日历`、`月度整体复盘`、`富途同步与导入` |
| 3. 亮/暗双主题对比度 | **PASS** | `/advisor` 与 `/review` 在亮色和暗色模式下对比度清晰、无异常遮挡 |
| 4. 手机端（390×844）与抽屉导航 | **PASS** | `/advisor` 实测 `scrollWidth === 390`（0 水平溢出），顶部抽屉菜单完整包含 7 项导航且「开仓决策」高亮 |

## 3. 验收结论

所有静态检查、92 项单元测试与浏览器端到端 QA 全部通过，满足 `v0.5.2` 发布条件。
