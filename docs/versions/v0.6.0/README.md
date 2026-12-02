# FearDesk v0.6.0 云端只读看板模式与首尔轻量部署（feardesk.jqfox.cn）

- **版本**：`v0.6.0`
- **发布日期**：`2026-12-03`
- **分支 / 标签**：`feardeskreview` / `v0.6.0`

## 1. 线下（本机）vs 云端功能隔离设计

统一由 `lib/runtime-mode.ts`（`NEXT_PUBLIC_RUNTIME_ENV=cloud`）控制，同一代码库无分叉支持两种形态：

| 功能 | 本机工作台（Mac `127.0.0.1:5191`） | 云端只读看板（首尔 `feardesk.jqfox.cn`） |
| --- | --- | --- |
| 市场总览 / 个股详情 / 收盘日报 / 版本记录 | 完整读写 | 完整只读展示（搜索/筛选/排序/分页/导出 CSV） |
| 开仓决策 / 复盘总览 / 交易规则 / 系统监控 | 完整可用 | 导航自动隐藏 + 页面级 `LocalOnlyGuard` 硬拦截 |
| 新增/删除标的、改机器人、手动发飞书 | 开放 | 前端隐藏 + `lib/http.ts` API 403 硬拦截（仅内部 `CLOUD_CRON_TOKEN` 可写） |
| 周一至周六 12:00 收盘日报与飞书推送 | 退为备用 | **由首尔云端 `scripts/run-cloud-server.mjs` 24 小时主跑** |

## 2. 首尔轻量生产部署架构

- **目录**：`/opt/feardesk-cloud`（独立于 `/home/ubuntu/feardesk-v0.3.9`，不触碰旧实例）
- **端口**：`127.0.0.1:5192`（仅监听回环，由 Nginx 80 端口反代 `server_name feardesk.jqfox.cn;`）
- **守护服务**：`feardesk-cloud.service`（`systemd` 开机自启、自动拉起）
- **行情与日报库**：从本机最新 `.wrangler/state` 初始化同步，不含任何 `.review-state/` 私人账本
