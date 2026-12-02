# FearDesk v0.4.0 技术方案（Architecture）

## 1. 架构设计总览
采用「全局双主题上下文 + 统一 Flowbite 应用壳 + 语义 CSS 变量全量接管」三层低风险改造方案，确保业务状态、API 调用与既有交互逻辑零回归：

```
app/layout.tsx
 └─ ThemeProvider (next-themes, attribute="class", defaultTheme="light")
     └─ FlowbiteShell (components/flowbite-shell.tsx)
         ├─ Topbar (fixed 64px: mobile menu / collapse / breadcrumb / theme toggle / status)
         ├─ Sidebar (PC collapsible 240px↔72px, Mobile slide-over drawer)
         └─ Main Content (bg-gray-50 dark:bg-gray-900, safe-area-bottom)
             └─ 各业务页 (去除重复 <header className="topbar">)
```

## 2. 样式与双主题接管策略
1. **Tailwind CSS v4 + `@custom-variant dark`**:
   - 在 `app/globals.css` 显式声明 `@custom-variant dark (&:where(.dark, .dark *));`，确保所有 `dark:*` 工具类严格跟随 `html.dark` 类名切换（不依赖系统暗黑模式造成漂移）。
2. **语义 CSS 变量重构（亮/暗双套 Token）**：
   - 将 `:root` 中的 `--desk-*` 切换为 Flowbite 科技蓝亮色系：
     - `--desk-accent: #2563eb` / `--desk-accent-hover: #1d4ed8`
     - `--desk-ground: #f9fafb` (`gray-50`)
     - `--desk-surface: #ffffff`
     - `--desk-soft: #f3f4f6` (`gray-100`)
     - `--desk-line: #e5e7eb` (`gray-200`)
     - `--desk-ink: #111827` (`gray-900`)
     - `--desk-muted: #6b7280` (`gray-500`)
     - `--desk-radius: 0.5rem` (`rounded-lg`)
   - 在 `.dark` 中定义完整暗色系：
     - `--desk-accent: #3b82f6` / `--desk-accent-hover: #2563eb`
     - `--desk-ground: #111827` (`gray-900`)
     - `--desk-surface: #1f2937` (`gray-800`)
     - `--desk-soft: #374151` (`gray-700`)
     - `--desk-line: #374151` (`gray-700`)
     - `--desk-ink: #f9fafb` (`gray-50`)
     - `--desk-muted: #9ca3af` (`gray-400`)
   - 同步清理 `app/globals.css`、`app/review/review.css`、`app/rules/rules.css` 中硬编码的 `white` / `#fff` / `#f5f8f7` 背景色，统一使用 `var(--desk-surface)` / `var(--desk-ground)` / `var(--desk-soft)`，使所有旧卡片、表格、弹窗、输入框自动适配亮/暗双主题。
   - `/monitor`（`components/monitor-desk.tsx`）直接采用 Flowbite Tailwind `bg-gray-50 dark:bg-gray-900`、`bg-white dark:bg-gray-800`、`border-gray-200 dark:border-gray-700` 与 `blue-600` 主按钮。
3. **移除各页重复 `<header className="topbar">`**:
   - 从 `components/desk.tsx`、`components/reports.tsx`、`components/review-desk.tsx`、`components/watch-rules.tsx`、`components/updates.tsx` 中移除各自重复的 `<header className="topbar">`，统一交由 `FlowbiteShell` 管理导航高亮、路径匹配与版本号展示。

## 3. Capacitor 底座设计
- 根目录新增 `capacitor.config.json`（参照 A 股工作台 `v1.7.0`）：
  - `appId`: `cn.feardesk.review`
  - `appName`: `FearDesk 恐慌复盘`
  - `webDir`: `public`
  - `server`: `{ "url": "http://127.0.0.1:5191", "cleartext": true }`
- 不修改现有 `vite.config.ts` 与 `wrangler` 构建链路，确保本机服务与 `launchd` 零影响。

## 4. 风险与回滚
- **风险**：CSS 变量切换可能遗漏局部硬编码亮色背景导致暗色模式下字色对比度不足。
- **应对**：通过 `rg` 扫描全部 CSS 硬编码色值 + 浏览器子代理在亮/暗双主题下全量逐页截图巡检，发现即修。
- **回滚**：全量改动集中在前端壳与样式文件，可随时单 commit 回退，零数据迁移风险。
