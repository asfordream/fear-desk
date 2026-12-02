# FearDesk v0.5.6 AI 诊断与挑刺数据包（方式 A+）

- **版本**：`v0.5.6`
- **发布日期**：`2026-12-02`
- **分支 / 标签**：`feardeskreview` / `v0.5.6`

## 1. 功能说明

采用 **方式 A+（零 API 费用、本机与未来云端通用）**，在不破坏确定性算账底座的前提下，新增两个结构化 AI 分析数据包入口（[lib/ai-prompts.ts](../../../lib/ai-prompts.ts)）：

1. **「月度整体复盘」→「AI 月度诊断包」**（`components/monthly-diagnosis-panel.tsx`）
   - 自动汇总当月成交结构（Call/Put 拆分与正股）、成交总额、手续费、FIFO 已实现毛/净盈亏、Top 15 底层标的明细（含主要合约与本人月度点评）及事前策略立案表现；
   - 一键复制进剪贴板，展开预览抽屉，提供「打开 Gemini 网页端（`https://gemini.google.com/app`）」直达按钮，也可直接粘贴至 Antigravity 对话进行深度诊断并提炼 `/rules` 新纪律。
2. **「开仓决策（/advisor）」→「AI 开仓挑刺包」**（`components/option-advisor.tsx`）
   - 下单前一键汇总当前标的实时恐慌分、收盘价、财报日、三闸门自检、策略结构、五格算账结果、开仓理由/退出计划及 `/rules` 勾选与未勾选清单；
   - 由大模型扮演「反方风控官（魔鬼代言人）」在下单前 30 秒指出 3 个致命盲点与规则冲突。

## 2. 验收结果

- **静态检查与单测**：`npx tsc --noEmit` 0 错误、`npx eslint` 0 错误、`npm run test:review` **92/92 通过**。
- **浏览器端到端 QA**：`/review?tab=monthly&month=2026-11` 与 `/advisor` 均返回 HTTP 200、**0 Console Errors、0 失败请求**；真实数据注入、自动复制提示、预览展开/收起与 Gemini 链接均验收通过。
