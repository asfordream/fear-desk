# FearDesk v0.5.0 发布记录（Release）

- **版本**：`v0.5.0`
- **分支**：`feardeskreview`
- **发布日期**：`2026-12-02`
- **下一阶段**：`v0.5.1`（富途 OpenD 网页端一键只读拉取 & 期权多腿归组 + 每月定时整体复盘报告）

## 变更摘要
1. **本机免解锁直达真实空间**：`/review` 默认进入 `真实 · 本人资料`（`live`）当前自然月（`YYYY-MM`），无需手找 `#local=` 启动链接。
2. **期权策略决策树 + 五格盈亏比计算卡**（`lib/option-advisor.ts`、`components/option-advisor.tsx`）：完整落地《S1 期权进阶课》7 大主力结构（含 `Wheel 轮子`、`BPS 牛差`、`CSP`、`Covered Call`、`Call 价差/LEAPS`、`Bear Put 对冲`、`正股 DCA` + `不交易`）、三闸门财报预警与五格算账器。
3. **联动 `/rules` 规则闭环**（`components/review-desk.tsx`）：开仓前自动拉取左侧 `/rules` 19 条启用规则供勾选，卖出复盘后支持一键提炼新规则直接回写 `/rules`。
