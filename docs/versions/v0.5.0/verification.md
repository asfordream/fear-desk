# FearDesk v0.5.0 QA 验证报告（Verification）

- **版本**：`v0.5.0`
- **日期**：`2026-12-02`
- **验收环境**：本机 `http://127.0.0.1:5191/review` + `http://127.0.0.1:18761/`

## 1. 静态检查与单元测试
- `npx tsc --noEmit`：**PASS**（0 errors）
- `npx eslint lib/option-advisor.ts components/option-advisor.tsx lib/releases.ts`：**PASS**（0 errors, 0 warnings）
- `npm run test:review`：**PASS**（92/92 Python 单测全部通过）

## 2. 浏览器实机验收（PC 1440×900 + 手机 390×844 + 亮/暗双主题）
- **免解锁与默认状态**：直接访问 `/review` 返回 HTTP 200，无解锁拦截，默认空间 `真实 · 本人资料`（`live`）、默认月份 `2026-12`、默认激活 Tab「开仓决策 · 期权向导」，0 Console Errors。
- **信号联动**：自动拉取 `NVDA` 恐慌分 `81 分`、收盘价 `$156.67`、行情日 `2026-12-01` 与财报日 `2027-02-24`。
- **决策树与五格计算卡**：
  - `无正股 + 看多·右侧企稳` → 推荐 `Bull Put Spread（牛差 BPS · 主力）`，五格计算卡准确输出净 Credit、最大亏损、盈亏平衡/预警线、安全垫与 ROC/保本胜率；
  - `看好·愿接货/轮子` → 推荐 `Wheel 轮子` 并展示三底线勾选；
  - `有正股` → 推荐 `Covered Call` 并展示三条件勾选；
- **规则联动**：自动加载左侧 `/rules` 全部 **19 条** 启用规则；交易档案页支持一键将复盘提炼回写至 `/rules`。
- **双端与双主题**：暗色/亮色对比度清晰；390×844 视口零横向溢出（`overflows390: []`）。
