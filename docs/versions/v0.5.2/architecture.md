# FearDesk v0.5.2 技术方案（Architecture）

## 1. 路由与页面拆分

| 路由 | 页面组件 | 核心职责 | 顶部控件 |
| --- | --- | --- | --- |
| `/advisor` | `app/advisor/page.tsx` → `components/advisor-desk.tsx` | 事前开仓决策：选标的 → 看恐慌分/财报 → 三闸门 → 策略决策树 → 五格算账 → 规则勾选 → 保存立案 | 右上角极简空间切换（真实 / 示例）+ 「查看复盘档案」链接 |
| `/review` | `app/review/page.tsx` → `components/review-desk.tsx` | 事后复盘与账本：4 标签（`交易档案与复盘`、`损益与日历`、`月度整体复盘`、`富途同步与导入`） | 账务筛选条（空间/月份/账户/币种/市场）+ OpenD/月报状态条 + 「去开仓决策」链接 |

## 2. 跨页数据打通

- **会话与数据共享**：`/advisor` 与 `/review` 均调用同一本机免解锁会话接口 `GET /api/review/v1/session`，并写入同一 `live` 或 `demo` 空间下的 `signals` 和 `cases` 接口。
- **跨页参数联动**：
  - 个股详情页（`components/desk.tsx`）的按钮改用原生 `<a href="/advisor?symbol=...">` 跳转，避免 `vinext` dev 模式下软导航 504。
  - `/advisor` 保存立案成功后，展示带 `<a href="/review?case=<id>&space=<space>">` 的提示条；`/review` 初始化时解析 `case` 与 `space` 参数并自动选中对应档案。

## 3. 导航与样式复用

- `components/flowbite-shell.tsx` 的 `NAV_ITEMS` 新增 `开仓决策`（`/advisor`，图标 `Compass`，`reviewOnly: true`），仍使用原生 `<a>` 标签跳转。
- `app/advisor/page.tsx` 引入 `../review/review.css`，复用统一的表单、卡片与提示条样式，不引入冗余 CSS。
