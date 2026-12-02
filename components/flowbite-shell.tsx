"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity,
  BookOpenCheck,
  Compass,
  FileText,
  GitBranch,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { APP_VERSION } from "@/lib/releases";
import { ENABLE_REVIEW, IS_CLOUD_MODE } from "@/lib/runtime-mode";

interface SubNavItem {
  href: string;
  label: string;
  tab: string;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
  reviewOnly?: boolean;
  children?: SubNavItem[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "市场总览",
    shortLabel: "总览",
    icon: LayoutDashboard,
    match: (p) => p === "/" || p.startsWith("/stocks/"),
  },
  {
    href: "/advisor",
    label: "开仓决策",
    shortLabel: "开仓",
    icon: Compass,
    match: (p) => p.startsWith("/advisor"),
    reviewOnly: true,
  },
  {
    href: "/review",
    label: "复盘总览",
    shortLabel: "复盘",
    icon: BookOpenCheck,
    match: (p) => p.startsWith("/review"),
    reviewOnly: true,
    children: [
      { href: "/review?tab=cases", label: "交易档案与复盘", tab: "cases" },
      { href: "/review?tab=overview", label: "损益与日历", tab: "overview" },
      { href: "/review?tab=monthly", label: "月度整体复盘", tab: "monthly" },
      { href: "/review?tab=imports", label: "富途同步与导入", tab: "imports" },
    ],
  },
  {
    href: "/reports",
    label: "收盘日报",
    shortLabel: "日报",
    icon: FileText,
    match: (p) => p.startsWith("/reports"),
  },
  {
    href: "/rules",
    label: "交易规则与观察",
    shortLabel: "规则",
    icon: SlidersHorizontal,
    match: (p) => p.startsWith("/rules"),
    reviewOnly: true,
  },
  {
    href: "/monitor",
    label: "系统监控",
    shortLabel: "监控",
    icon: Server,
    match: (p) => p.startsWith("/monitor"),
    reviewOnly: true,
  },
  {
    href: "/updates",
    label: "版本与需求",
    shortLabel: "版本",
    icon: GitBranch,
    match: (p) => p.startsWith("/updates"),
  },
];

const SIDEBAR_STORAGE_KEY = "feardesk.sidebar.collapsed";

export function FlowbiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reviewTab, setReviewTab] = useState("cases");

  const showReview = ENABLE_REVIEW;
  const items = NAV_ITEMS.filter((item) => !item.reviewOnly || showReview);
  const activeItem = items.find((item) => item.match(pathname)) ?? items[0];

  useEffect(() => {
    const syncTab = () => {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t) setReviewTab(t);
      else setReviewTab("cases");
    };
    const onTabEvent = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) setReviewTab(detail);
    };
    const timer = setTimeout(() => {
      setMounted(true);
      syncTab();
      try {
        if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1") {
          setCollapsed(true);
        }
      } catch {
        // ignore storage errors
      }
    }, 0);
    window.addEventListener("feardesk:review-tab", onTabEvent);
    window.addEventListener("popstate", syncTab);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("feardesk:review-tab", onTabEvent);
      window.removeEventListener("popstate", syncTab);
    };
  }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleTheme = () => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      {/* Fixed Top Navbar */}
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-gray-200 bg-white/95 backdrop-blur-xs dark:border-gray-700 dark:bg-gray-800/95">
        <div className="flex h-full items-center justify-between px-3 sm:px-5">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Mobile drawer button */}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "关闭导航菜单" : "打开导航菜单"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-transparent bg-transparent p-0 text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            {/* Desktop collapse button */}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
              title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-transparent bg-transparent p-0 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-5 w-5" />
              ) : (
                <PanelLeftClose className="h-5 w-5" />
              )}
            </button>

            <a
              href="/"
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-1 text-gray-900 dark:text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                <Activity className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-tight">FearDesk</span>
            </a>

            <span className="hidden h-5 w-px bg-gray-200 dark:bg-gray-700 sm:inline-block" />
            <span className="hidden text-sm font-medium text-gray-500 dark:text-gray-400 sm:inline-block">
              {pathname.startsWith("/stocks/")
                ? `标的详情 · ${decodeURIComponent(pathname.replace("/stocks/", ""))}`
                : activeItem.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {IS_CLOUD_MODE ? "云端看板" : "本机工作台"} · v{APP_VERSION}
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="切换亮色或暗色主题"
              title={mounted && resolvedTheme === "dark" ? "切换为亮色模式" : "切换为暗色模式"}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-0 text-xs font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
            >
              {mounted && resolvedTheme === "dark" ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span className="hidden sm:inline">亮色</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-blue-600" />
                  <span className="hidden sm:inline">暗色</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="主侧边栏导航"
        className={`fixed bottom-0 left-0 top-16 z-30 hidden flex-col border-r border-gray-200 bg-white transition-all duration-200 dark:border-gray-700 dark:bg-gray-800 lg:flex ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <div key={item.href}>
                <a
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  aria-current={active && !item.children ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                      : "text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                  } ${collapsed ? "justify-center px-0" : ""}`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      active
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-gray-500 dark:text-gray-400"
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </a>
                {!collapsed && item.children && (
                  <div className="ml-5 mt-1 space-y-0.5 border-l border-gray-200 pl-3 dark:border-gray-700">
                    {item.children.map((sub) => {
                      const subActive = active && reviewTab === sub.tab;
                      return (
                        <a
                          key={sub.href}
                          href={sub.href}
                          aria-current={subActive ? "page" : undefined}
                          className={`flex min-h-9 items-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            subActive
                              ? "bg-blue-600 text-white shadow-xs"
                              : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
                          }`}
                        >
                          {sub.label}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-gray-200 p-3 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {collapsed ? (
            <div className="text-center font-mono">v{APP_VERSION}</div>
          ) : (
            <div className="flex items-center justify-between">
              <span>Flowbite UI</span>
              <span className="font-mono">v{APP_VERSION}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="移动端导航菜单">
          <div
            className="fixed inset-0 bg-gray-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed bottom-0 left-0 top-0 flex w-68 max-w-[82vw] flex-col border-r border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800">
            <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4 dark:border-gray-700">
              <a
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 text-gray-900 dark:text-white"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Activity className="h-4 w-4" />
                </span>
                <span className="text-lg font-bold tracking-tight">FearDesk</span>
              </a>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="关闭菜单"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-transparent bg-transparent p-0 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {items.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <div key={item.href}>
                    <a
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active && !item.children ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                          : "text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          active
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-gray-500 dark:text-gray-400"
                        }`}
                      />
                      <span>{item.label}</span>
                    </a>
                    {item.children && (
                      <div className="ml-5 mt-1 space-y-0.5 border-l border-gray-200 pl-3 dark:border-gray-700">
                        {item.children.map((sub) => {
                          const subActive = active && reviewTab === sub.tab;
                          return (
                            <a
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setMobileOpen(false)}
                              aria-current={subActive ? "page" : undefined}
                              className={`flex min-h-10 items-center rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                subActive
                                  ? "bg-blue-600 text-white shadow-xs"
                                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
                              }`}
                            >
                              {sub.label}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="border-t border-gray-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
              FearDesk {IS_CLOUD_MODE ? "云端看板" : "本机工作台"} · v{APP_VERSION}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`min-w-0 overflow-x-clip pt-16 pb-[max(1.5rem,env(safe-area-inset-bottom))] transition-all duration-200 ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-60"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
