# FearDesk v0.5.3 需求与方案（PRD & Architecture）

- **版本**：`v0.5.3`
- **日期**：`2026-12-02`
- **状态**：已发布

## 1. 需求背景

1. 用户希望在左侧主导航「复盘总览」下方直接展开 4 个子菜单（子 tab），一点即达对应功能区，无需先点复盘总览再二次点击页面中部标签。
2. 在「月度整体复盘」内，用户希望一进来就能直接看到所有可点击的月份，点选任意月份原地直接刷新并呈现当月统计、原币损益与分策略战绩，不再跳转到其他标签或依赖顶部小日期选择器。

## 2. 技术实现

- **`components/flowbite-shell.tsx`**：在 `复盘总览` 导航项下新增 4 个 `children` 子菜单（`/review?tab=cases|overview|monthly|imports`），桌面侧边栏与移动端抽屉统一展示，并通过 `feardesk:review-tab` 自定义事件与 `URLSearchParams` 保持与页内标签双向同步高亮。
- **`components/monthly-diagnosis-panel.tsx`**：顶部新增全月份快选条（自动覆盖本年当前月倒序至 01 月及所有历史月报月份，绿点标识已保存月报），原地点击切换；并内置本月原币损益汇总条与「一键核算本月盈亏 / 刷新月报」按钮。
- **`components/review-desk.tsx`**：支持读取/同步 `?tab=` 和 `?month=` 参数；定时月报列表点击月份改为原地留在 `monthly` 切换月份数据。
- **富途同步修复**（纳入 `v0.5.3` 发布周期）：修复 `FutuSyncPanel` 账户字段映射（展示真实尾号、实盘/模拟盘与活跃状态）及 `local-review/service.py` 异步执行 `broker_sync`。
