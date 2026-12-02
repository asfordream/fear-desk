"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { HealthStatus, MonitorSnapshot } from "@/types/monitor";

const REFRESH_INTERVAL_SEC = 15;

function StatusBadge({ status }: { status: HealthStatus }) {
  const map: Record<
    HealthStatus,
    { label: string; dot: string; badge: string }
  > = {
    healthy: {
      label: "运行正常",
      dot: "bg-emerald-500",
      badge:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
    },
    degraded: {
      label: "状态降级 / 告警",
      dot: "bg-amber-500",
      badge:
        "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
    },
    down: {
      label: "连接中断 / 异常",
      dot: "bg-rose-500",
      badge:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
    },
    unknown: {
      label: "检测中",
      dot: "bg-gray-400",
      badge:
        "bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600",
    },
  };

  const current = map[status] ?? map.unknown;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${current.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${current.dot}`} />
      {current.label}
    </span>
  );
}

function ProgressBar({
  percent,
  tone = "blue",
}: {
  percent: number;
  tone?: "blue" | "auto";
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  let barColor = "bg-blue-600 dark:bg-blue-500";
  if (tone === "auto") {
    if (clamped >= 88) barColor = "bg-rose-500";
    else if (clamped >= 72) barColor = "bg-amber-500";
    else barColor = "bg-emerald-600 dark:bg-emerald-500";
  }

  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天 ${hours}小时`;
  return `${hours}小时 ${mins}分钟`;
}

export function MonitorDesk({
  initialData,
}: {
  initialData?: MonitorSnapshot | null;
}) {
  const [data, setData] = useState<MonitorSnapshot | null>(initialData ?? null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [deepChecking, setDeepChecking] = useState<boolean>(false);
  const [runningTick, setRunningTick] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [countdown, setCountdown] = useState<number>(REFRESH_INTERVAL_SEC);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/monitor", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: MonitorSnapshot = await res.json();
      setData(json);
      setCountdown(REFRESH_INTERVAL_SEC);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "监控数据拉取失败");
    } finally {
      setLoading(false);
    }
  }, []);

  const triggerDeepCheck = async () => {
    setDeepChecking(true);
    setToastMsg(null);
    try {
      const res = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deep_check" }),
      });
      const json = (await res.json()) as {
        snapshot?: MonitorSnapshot;
        message?: string;
      };
      if (json.snapshot) {
        setData(json.snapshot);
        setCountdown(REFRESH_INTERVAL_SEC);
      }
      setToastMsg(json.message || "深度自检已完成");
      setTimeout(() => setToastMsg(null), 4000);
    } catch {
      setErrorMsg("深度巡检请求失败");
    } finally {
      setDeepChecking(false);
    }
  };

  const triggerDailyTick = async () => {
    setRunningTick(true);
    setToastMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_daily_tick" }),
      });
      const json = (await res.json()) as {
        snapshot?: MonitorSnapshot;
        message?: string;
      };
      if (json.snapshot) {
        setData(json.snapshot);
        setCountdown(REFRESH_INTERVAL_SEC);
      }
      setToastMsg(json.message || "已触发收盘日报调度");
      setTimeout(() => setToastMsg(null), 5000);
    } catch {
      setErrorMsg("手动触发收盘日报调度失败");
    } finally {
      setRunningTick(false);
    }
  };

  useEffect(() => {
    if (initialData) return;
    const timer = setTimeout(() => {
      void fetchSnapshot();
    }, 0);
    return () => clearTimeout(timer);
  }, [initialData, fetchSnapshot]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchSnapshot();
          return REFRESH_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchSnapshot]);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-4 rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">
                服务与系统监控台
              </h1>
              <StatusBadge status={data?.overallStatus ?? "unknown"} />
              {data && (
                <span className="text-xs text-gray-500 tabular-nums dark:text-gray-400">
                  探针耗时 {data.durationMs}ms · 更新于{" "}
                  {new Date(data.timestamp).toLocaleTimeString("zh-CN", {
                    hour12: false,
                  })}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              实时观测 FearDesk 本地前端 (5191)、私人核算后台 (18761)、D1/规则 SQLite 库、内置收盘日报调度与 macOS 宿主负载
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                autoRefresh
                  ? "border-gray-300 bg-gray-50 text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                  : "border-gray-200 bg-white text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-gray-400"
                }`}
              />
              {autoRefresh ? `15s 自动刷新 (${countdown}s)` : "自动刷新已暂停"}
            </button>

            <button
              type="button"
              onClick={() => void fetchSnapshot()}
              disabled={loading}
              className="min-h-11 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
            >
              {loading ? "探测中..." : "立即刷新"}
            </button>

            <button
              type="button"
              onClick={() => void triggerDeepCheck()}
              disabled={deepChecking}
              className="min-h-11 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {deepChecking ? "执行深度自检..." : "深度 SQLite 巡检"}
            </button>
          </div>
        </div>

        {toastMsg && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
            {toastMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
            监控探针异常：{errorMsg}
          </div>
        )}

        <section className="mb-6">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            1. 核心本地服务连通性
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(data?.services ?? []).map((svc) => (
              <div
                key={svc.id}
                className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-gray-900 dark:text-white">
                      {svc.name}
                    </div>
                    <code className="mt-1 inline-block max-w-full break-all rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                      {svc.endpoint}
                    </code>
                  </div>
                  <StatusBadge status={svc.status} />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs dark:border-gray-700">
                  <span className="text-gray-500 dark:text-gray-400">{svc.detail}</span>
                  <span className="font-mono font-medium text-gray-800 tabular-nums dark:text-gray-200">
                    {svc.latencyMs !== null ? `${svc.latencyMs} ms` : "-- ms"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            2. 本地 SQLite 数据库健康
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(data?.databases ?? []).map((db) => {
              const dbStatus: HealthStatus =
                db.integrity === "ok"
                  ? "healthy"
                  : db.integrity === "missing"
                  ? "degraded"
                  : "down";

              return (
                <div
                  key={db.id}
                  className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-gray-900 dark:text-white">
                        {db.name}
                      </div>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-gray-400 dark:text-gray-500">
                        {db.filePath}
                      </p>
                    </div>
                    <StatusBadge status={dbStatus} />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-900/60">
                    <div>
                      <div className="text-[11px] text-gray-500 dark:text-gray-400">
                        {db.metricLabel}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-gray-900 tabular-nums dark:text-white">
                        {db.metricValue}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-gray-500 dark:text-gray-400">
                        文件体积
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-gray-900 tabular-nums dark:text-white">
                        {db.exists ? `${db.sizeKb.toLocaleString()} KB` : "N/A"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                    {db.detail}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {data?.scheduler && (
          <section className="mb-6">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              3. 收盘日报内置调度与飞书推送
            </h2>
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-semibold text-gray-900 dark:text-white">
                      内置收盘日报调度器
                    </span>
                    <StatusBadge status={data.scheduler.status} />
                    {data.scheduler.running && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
                        执行中
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    计划：{data.scheduler.schedule} · 飞书自动推送：
                    {data.scheduler.feishuConfigured ? "已配置" : "未配置"} · 开机自启 (launchd)：
                    {data.scheduler.launchdLoaded ? "已加载" : "未加载"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void triggerDailyTick()}
                  disabled={runningTick || !data.scheduler.feishuConfigured}
                  className="min-h-11 shrink-0 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                >
                  {runningTick ? "触发中..." : "立即执行一次日报调度"}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-900/60 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    今日日期
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-gray-900 tabular-nums dark:text-white">
                    {data.scheduler.today}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    今日日报生成
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-white">
                    {data.scheduler.todayGeneration}
                    {data.scheduler.todayTradeDate
                      ? ` (${data.scheduler.todayTradeDate})`
                      : ""}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    飞书推送状态
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-white">
                    {data.scheduler.todayDelivery}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    最近检查 / 下次检查
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-gray-800 tabular-nums dark:text-gray-200">
                    {data.scheduler.lastCheckedAt
                      ? new Date(data.scheduler.lastCheckedAt).toLocaleTimeString(
                          "zh-CN",
                          { hour12: false }
                        )
                      : "--:--:--"}
                    {" / "}
                    {data.scheduler.nextCheckAt
                      ? new Date(data.scheduler.nextCheckAt).toLocaleTimeString(
                          "zh-CN",
                          { hour12: false }
                        )
                      : "--:--:--"}
                  </div>
                </div>
              </div>

              <div className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                状态说明：{data.scheduler.lastMessage}（动作：{data.scheduler.lastAction}）
              </div>
            </div>
          </section>
        )}

        {data?.system && (
          <section className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                4. 本机系统资源 ({data.system.hostname} · {data.system.platform})
              </h2>
              <span className="text-xs text-gray-400 dark:text-gray-500">
                已持续运行 {formatUptime(data.system.uptimeSeconds)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    CPU 负载估算
                  </span>
                  <span className="text-xl font-semibold text-gray-900 tabular-nums dark:text-white">
                    {data.system.cpuUsagePercent}%
                  </span>
                </div>
                <div className="mt-3">
                  <ProgressBar
                    percent={data.system.cpuUsagePercent}
                    tone="auto"
                  />
                </div>
                <div className="mt-2.5 text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                  Load Avg (1/5/15m): {data.system.loadAvg.join(" / ")}
                </div>
              </div>

              <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    物理内存使用率
                  </span>
                  <span className="text-xl font-semibold text-gray-900 tabular-nums dark:text-white">
                    {data.system.memory.usagePercent}%
                  </span>
                </div>
                <div className="mt-3">
                  <ProgressBar
                    percent={data.system.memory.usagePercent}
                    tone="auto"
                  />
                </div>
                <div className="mt-2.5 text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                  已用 {data.system.memory.usedGb} GB / 总计{" "}
                  {data.system.memory.totalGb} GB
                </div>
              </div>

              <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    磁盘剩余空间 ({data.system.disk.mount})
                  </span>
                  <span className="text-xl font-semibold text-gray-900 tabular-nums dark:text-white">
                    {data.system.disk.freeGb} GB
                  </span>
                </div>
                <div className="mt-3">
                  <ProgressBar
                    percent={data.system.disk.usagePercent}
                    tone="auto"
                  />
                </div>
                <div className="mt-2.5 text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                  已占用 {data.system.disk.usagePercent}% · 总容量{" "}
                  {data.system.disk.totalGb} GB
                </div>
              </div>
            </div>
          </section>
        )}

        {data?.system && (
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              5. Node / Python 关键进程 ({data.system.processes.length})
            </h2>
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-xs dark:border-gray-700 dark:bg-gray-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-700/60 dark:text-gray-300">
                  <tr>
                    <th className="w-24 px-4 py-2.5 font-medium">PID</th>
                    <th className="w-24 px-4 py-2.5 font-medium">运行时</th>
                    <th className="px-4 py-2.5 font-medium">启动命令与路径</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {data.system.processes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-6 text-center text-gray-400 dark:text-gray-500"
                      >
                        未检测到活跃的 Node 或 Python 业务进程
                      </td>
                    </tr>
                  ) : (
                    data.system.processes.map((proc) => (
                      <tr
                        key={proc.pid}
                        className="hover:bg-gray-50 dark:hover:bg-gray-700/40"
                      >
                        <td className="px-4 py-2.5 font-mono font-semibold text-gray-800 tabular-nums dark:text-gray-200">
                          {proc.pid}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                              proc.runtime === "Python"
                                ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            }`}
                          >
                            {proc.runtime}
                          </span>
                        </td>
                        <td className="break-all px-4 py-2.5 font-mono text-[11px] text-gray-600 dark:text-gray-300">
                          {proc.command}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <div className="mt-6 flex justify-end">
          <Link
            href="/"
            className="text-xs text-blue-600 hover:underline dark:text-blue-400"
          >
            ← 返回 FearDesk 恐慌观察主台
          </Link>
        </div>
      </div>
    </div>
  );
}
