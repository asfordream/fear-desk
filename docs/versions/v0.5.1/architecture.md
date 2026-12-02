# FearDesk v0.5.1 技术方案（Architecture）

## 1. 后端薄封装（复用 `review-ledger` 只读富途适配器）
- `build/local-review-plugin.mjs`：在路由白名单中放行 `live/broker/(doctor|accounts|sync)`（严格限定 `live` 真实空间、本机回环 + POST CSRF 校验）。
- `local-review/service.py`：新增 3 个只读路由：
  - `GET /api/review/v1/live/broker/doctor`：调用 `review.connector.doctor()` 返回 OpenD 可达性、SDK 安装状态与 Python 版本；
  - `POST /api/review/v1/live/broker/accounts`：调用 `review.connector.query(store.root, 'accounts', market=...)` 返回脱敏账户列表；
  - `POST /api/review/v1/live/broker/sync`：调用 `review.sync.sync_month(store, account, month, market)` 拉取指定月份成交与费用并自动触发报告缓存失效。

## 2. 月度整体复盘统计（`lib/monthly-review.ts`）
- 纯前端确定性聚合模块，基于当月 `Overview` 的 `cases`、`fills`、`report.result`：
  - 区分期权（`asset_type === 'OPTION'` 或美股期权合约形态）与正股成交笔数、归属毛/净盈亏；
  - 按 `STRATEGY_CATALOG` 分组统计各策略立案数、已关联成交数、已复盘数、盈利/亏损笔数及原币盈亏汇总；
  - 统计「事前信号立案占比」「复盘完成率」等纪律指标。

## 3. 前端 5-Tab 收口（`components/review-desk.tsx`）
- 导航精简为 5 个主 Tab：`advisor` / `cases` / `overview` / `monthly` / `imports`；
- `monthly` Tab 顶部展示月度分策略诊断与期权/正股拆分卡片，下方保留持久月报任务、历史版本复算与导出；
- `imports` Tab 顶部展示富途 OpenD 实时诊断 + 一键读取账户 + 一键拉取本月成交，下方 `<details>` 折叠保留高级手工 JSON 导入。
