# FearDesk v0.5.0 技术方案（Architecture）

## 1. 模块拆分
- **纯逻辑模块 `lib/option-advisor.ts`**：
  - 固化来自《S1 · 期权基础课》与《S1 · 期权进阶课》的 7 大策略元数据（`bps`, `csp`, `covered_call`, `wheel`, `call_spread_leaps`, `bear_put_hedge`, `stock_dca` + `no_trade`），包含适用场景、参数基准、禁区警告、默认退出纪律（如 BPS `30%/50%/75%` GTC 止盈与 `short strike × 105%` 预警线）。
  - 提供确定性决策树求值函数 `evaluateOptionTree(input)` 与五格盈亏比计算函数 `calcSpreadMetrics({ spot, shortStrike, shortPremium, longStrike, longPremium })`（支持 BPS 信用价差自动算净 Credit、最大亏损、盈亏平衡、安全垫 %、ROC、保本胜率与甜蜜带判定）。
- **互动 UI 组件 `components/option-advisor.tsx`**：
  - Flowbite 卡片风格（完整支持 `dark:` 暗色模式与 390px 手机单列）；
  - 顶部可输入/带入美股代码，调用 `/api/stocks/<symbol>` 自动拉取 FearDesk 最新恐慌分、现价、形态与财报日期；
  - 决策树向导 + 五格计算卡 + 联动左侧 `/rules` 启用规则勾选列表 + 精简开仓表单，点击「保存开仓档案」回调写入 `/api/review/v1/{space}/cases`。
- **复盘工作台升级 `components/review-desk.tsx`**：
  - 默认空间改为 `'live'`、默认月份改为上海时区当前月 `YYYY-MM`；
  - 顶部新增高频主 Tab **「开仓决策（期权向导）」**（`advisor`），放在第一位或与「损益与日历」并列，支持 `?symbol=NVDA` 自动直达决策向导并预填行情信号；
  - 在交易档案（`cases`）的同屏对照区增强「卖出/平仓纪律自查清单」及 **「一键提炼为新规则（写入左侧 `/rules`）」**（调用 `POST /api/review/v1/live/watch-rules` `{ action: 'save', kind: 'manual', title, text }`）。

## 2. 安全与兼容性
- 不修改 `local-review/service.py` 既有核算引擎与 SQLite 表结构，92 项 Python 单测保持 100% 兼容；
- 保留 `build/local-review-plugin.mjs` 回环 IP（`127.0.0.1`）与 CSRF 校验，确保只有本机浏览器可读写私人复盘数据。
