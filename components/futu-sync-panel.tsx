"use client";

import React, { useCallback, useEffect, useState } from "react";
import { DownloadCloud, Plug, RefreshCw, ShieldAlert } from "lucide-react";

interface BrokerDoctor {
  python: string;
  sdk_installed: boolean;
  opend_reachable: boolean;
  host: string;
  port: number;
}

interface BrokerAccount {
  account?: string;
  account_key?: string;
  acc_id?: string | number;
  environment?: string;
  trd_env?: string;
  status?: string;
  tail?: string;
  type?: string;
  firm?: string;
  markets?: string[];
  trdmarket_auth?: string[];
  label?: string;
}

function accountKey(a: BrokerAccount): string {
  return String(a.account || a.account_key || a.acc_id || "");
}

function formatAccountLabel(a: BrokerAccount): string {
  const key = accountKey(a);
  if (a.label) return a.label;
  const env = (a.environment || a.trd_env || "REAL") === "REAL" ? "实盘" : "模拟盘";
  const tail = a.tail && a.tail !== "N/A" ? `尾号 ${a.tail}` : key.slice(0, 12);
  const status = a.status === "DISABLED" ? " · 已停用" : a.status === "ACTIVE" ? " · 活跃" : "";
  const typ = a.type ? ` ${a.type}` : "";
  return `${tail}（${env}${typ}${status}）`;
}

export function FutuSyncPanel({
  space,
  month,
  csrf,
  onSynced,
}: {
  space: "demo" | "live";
  month: string;
  csrf: string;
  onSynced: () => Promise<void>;
}) {
  const [doc, setDoc] = useState<BrokerDoctor | null>(null);
  const [market, setMarket] = useState<"US" | "HK">("US");
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [selectedAcc, setSelectedAcc] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const checkDoctor = useCallback(async () => {
    try {
      const r = await fetch("/api/review/v1/live/broker/doctor", {
        credentials: "same-origin",
      });
      const b = (await r.json()) as { data?: BrokerDoctor };
      if (r.ok && b.data) setDoc(b.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void checkDoctor();
    }, 0);
    return () => clearTimeout(timer);
  }, [checkDoctor]);

  const loadAccounts = async () => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/review/v1/live/broker/accounts", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-review-csrf": csrf,
        },
        body: JSON.stringify({ market, port: 11111 }),
      });
      const b = (await r.json()) as {
        data?: { accounts?: BrokerAccount[] };
        error?: { message?: string };
      };
      if (!r.ok) throw new Error(b.error?.message || "读取富途账户失败");
      const list = b.data?.accounts ?? [];
      const sorted = [...list].sort((a, b) => {
        const score = (x: BrokerAccount) =>
          ((x.environment || x.trd_env) === "REAL" ? 2 : 0) +
          (x.status === "ACTIVE" ? 1 : 0);
        return score(b) - score(a);
      });
      setAccounts(sorted);
      if (sorted.length > 0) {
        const firstKey = accountKey(sorted[0]);
        setSelectedAcc(firstKey);
        setMsg(
          `已只读获取 ${sorted.length} 个富途账户，已默认选中 ${formatAccountLabel(sorted[0])}，现在可点击右侧蓝色按钮拉取 ${month} 成交。`
        );
      } else {
        setMsg("未在当前市场检测到实盘账户，请确认 OpenD 已登录并开通市场权限。");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "读取富途账户失败");
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    if (!selectedAcc) {
      setErr("请先点击「读取富途实盘账户」并选择账户");
      return;
    }
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/review/v1/live/broker/sync", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-review-csrf": csrf,
        },
        body: JSON.stringify({ account: selectedAcc, month, market, port: 11111 }),
      });
      const b = (await r.json()) as {
        data?: {
          status?: string;
          inserted?: number;
          duplicates?: number;
          conflicts?: number;
          fees_attached?: number;
        };
        error?: { message?: string };
      };
      if (!r.ok) throw new Error(b.error?.message || "拉取成交失败");
      const d = b.data ?? {};
      if (d.status === "FAILED") {
        setErr("OpenD 拉取未成功，已保留原始尝试日志，请检查 OpenD 登录与市场权限后重试。");
      } else {
        setMsg(
          `同步完成（${month} · ${market}）：新增 ${d.inserted ?? 0} 条，去重 ${d.duplicates ?? 0} 条，冲突 ${d.conflicts ?? 0} 条，已附完整费用 ${d.fees_attached ?? 0} 条。`
        );
        await onSynced();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "同步成交失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-5 rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
            <Plug className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            富途 OpenD 本机只读同步（美股正股 + 期权）
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            严格只读接口（无下单/撤单权限）；稳定成交键自动去重、缺失费用绝不补零、原始报文落盘留证
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkDoctor()}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          重测 OpenD 连通性
        </button>
      </div>

      {/* 环境连通性状态条 */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60 sm:grid-cols-3">
        <div>
          <div className="text-[11px] text-gray-500 dark:text-gray-400">OpenD 端口 (127.0.0.1:11111)</div>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                doc?.opend_reachable ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className="text-gray-900 dark:text-white">
              {doc ? (doc.opend_reachable ? "本机可达" : "未检测到运行") : "检测中…"}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 dark:text-gray-400">futu-api Python SDK</div>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                doc?.sdk_installed ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
            <span className="text-gray-900 dark:text-white">
              {doc ? (doc.sdk_installed ? "已就绪" : "未安装 futu-api") : "检测中…"}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 dark:text-gray-400">当前同步目标</div>
          <div className="mt-1 text-sm font-semibold text-gray-900 tabular-nums dark:text-white">
            {space === "live" ? `真实空间 · ${month}` : "示例空间（仅支持真实空间同步）"}
          </div>
        </div>
      </div>

      {space !== "live" && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          请先在顶部将「空间」切回「真实 · 本人资料」再执行富途实盘只读拉取。
        </div>
      )}

      {/* 操作栏 */}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="!mb-0 text-xs text-gray-600 dark:text-gray-300">
          市场
          <select
            value={market}
            onChange={(e) => setMarket(e.target.value as "US" | "HK")}
            className="mt-1 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
          >
            <option value="US">美股 (US · 含美股期权)</option>
            <option value="HK">港股 (HK)</option>
          </select>
        </label>

        <button
          type="button"
          disabled={busy || space !== "live"}
          onClick={() => void loadAccounts()}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
        >
          1. 读取富途实盘账户
        </button>

        {accounts.length > 0 && (
          <label className="!mb-0 text-xs text-gray-600 dark:text-gray-300">
            选择脱敏账户
            <select
              value={selectedAcc}
              onChange={(e) => setSelectedAcc(e.target.value)}
              className="mt-1 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              {accounts.map((a, idx) => {
                const key = accountKey(a) || String(idx);
                return (
                  <option key={key} value={key}>
                    {formatAccountLabel(a)}
                  </option>
                );
              })}
            </select>
          </label>
        )}

        <button
          type="button"
          disabled={busy || space !== "live" || !selectedAcc}
          onClick={() => void syncNow()}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <DownloadCloud className="h-4 w-4" />
          {busy ? "只读拉取中…" : `2. 一键拉取 ${month} 成交`}
        </button>
      </div>

      {msg && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {err}
        </div>
      )}
    </section>
  );
}
