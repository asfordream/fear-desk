# FearDesk v0.5.1 发布说明（Release Notes）

- **版本号**：`v0.5.1`
- **发布日期**：`2026-12-02`
- **分支 / 标签**：`feardeskreview` / `v0.5.1`

## 核心更新

1. **复盘总览标签精简为 5 步交易闭环**
   - 移除与「期权决策向导」「左侧 `/rules`」功能重叠的旧 `信号与标的` 和 `经验库` 标签。
   - 按实际交易顺序重组为 5 个清晰分区：`开仓决策 · 期权向导` → `交易档案与复盘` → `损益与日历` → `月度整体复盘` → `富途同步与导入`。
2. **富途 OpenD 网页端只读一键同步**
   - 后端放行并接入 3 个本机只读路由：`GET /api/review/v1/live/broker/doctor`、`POST /api/review/v1/live/broker/accounts`、`POST /api/review/v1/live/broker/sync`，底层复用 `review-ledger` 只读白名单接口（不触碰任何下单或改单接口）。
   - 前端新增 `FutuSyncPanel`，实时展示 OpenD 连通状态与 `futu-api` SDK 状态，支持美股（含美股期权）/港股市场切换、读取脱敏账户并按月一键同步成交。原手工 JSON 导入与资料版本追加折叠为离线兜底。
3. **月度整体复盘诊断（期权 / 正股 & 分策略战绩）**
   - 新增 `lib/monthly-review.ts` 与 `MonthlyDiagnosisPanel`，在「月度整体复盘」顶部自动统计当月期权/正股立案与成交笔数、事前按信号立案率、平仓对照复盘率以及分策略胜负与归属盈亏，并与下方定时月度报告及历史版本复算能力无缝衔接。

## 边界与限制

- 富途一键拉取需本机开启 Futu OpenD 客户端并登录对应市场权限；未连接 OpenD 时明确提示状态，绝不伪造零成交。
- 本次发布仅作用于本机 `feardeskreview` 开发线与本机 `launchd` 服务，不触碰原 FearDesk 生产站点或数据库。
