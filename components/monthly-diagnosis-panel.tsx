"use client";

import React, { Fragment, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageSquareText,
  Sparkles,
} from "lucide-react";
import type { MonthlyDiagnosis, SymbolMonthlyRow } from "@/lib/monthly-review";
import { buildMonthlyAiPrompt, copyTextToClipboard } from "@/lib/ai-prompts";

export interface MonthOption {
  month: string;
  jobStatus?: string;
}

export interface MonthlyPnlSummary {
  account: string;
  currency: string;
  gross: string;
  net: string | null;
  fee: string | null;
}

const fmtNum = (n: number, digits = 2) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const fmtMoney = (n: number, currency = "USD") => {
  const prefix = currency === "USD" ? "$" : `${currency} `;
  return `${prefix}${fmtNum(n, 2)}`;
};

const fmtSignedMoney = (n: number, currency = "USD") => {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  const prefix = currency === "USD" ? "$" : `${currency} `;
  return `${sign}${prefix}${fmtNum(Math.abs(n), 2)}`;
};

const fmtAmt = (v: string | null | undefined, c = "USD") =>
  v == null ? "未知" : `${v} ${c}`;

type AssetFilter = "all" | "option" | "stock";
type SortKey = "fills" | "turnover" | "fee" | "pnl";

export function MonthlyDiagnosisPanel({
  space,
  month,
  availableMonths,
  onSelectMonth,
  onGenerateReport,
  hasReport,
  busy,
  loading,
  reportSummaries = [],
  diagnosis,
}: {
  space: "demo" | "live";
  month: string;
  availableMonths: MonthOption[];
  onSelectMonth: (m: string) => void;
  onGenerateReport?: () => void;
  hasReport?: boolean;
  busy?: boolean;
  loading?: boolean;
  reportSummaries?: MonthlyPnlSummary[];
  diagnosis: MonthlyDiagnosis;
}) {
  const [filter, setFilter] = useState<AssetFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("fills");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savedKey, setSavedKey] = useState<string>("");
  const [aiPrompt, setAiPrompt] = useState<string>("");
  const [copiedAi, setCopiedAi] = useState<boolean>(false);

  const storageKey = `feardesk.monthly.notes.${space}.${month}`;

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(storageKey);
        setNotes(raw ? (JSON.parse(raw) as Record<string, string>) : {});
      } catch {
        setNotes({});
      }
      setExpanded({});
      setAiPrompt("");
      setCopiedAi(false);
    }, 0);
    return () => clearTimeout(t);
  }, [storageKey]);

  const updateNote = (rowKey: string, value: string) => {
    setNotes((prev) => {
      const next = { ...prev, [rowKey]: value };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
    setSavedKey(rowKey);
  };

  const handleGenerateAiPack = async () => {
    const prompt = buildMonthlyAiPrompt({
      month,
      diagnosis,
      reportSummaries,
      notes,
    });
    setAiPrompt(prompt);
    const ok = await copyTextToClipboard(prompt);
    setCopiedAi(ok);
  };

  const toggleExpand = (rowKey: string) => {
    setExpanded((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  const signalRate =
    diagnosis.totalCases > 0
      ? Math.round((diagnosis.signalBackedCases / diagnosis.totalCases) * 100)
      : 0;
  const reviewRate =
    diagnosis.totalCases > 0
      ? Math.round((diagnosis.reviewedCases / diagnosis.totalCases) * 100)
      : 0;

  const totalFills = diagnosis.optionFillCount + diagnosis.stockFillCount;

  const feeEntries = Object.entries(diagnosis.totalFeeByCurrency);
  const turnoverEntries = Object.entries(diagnosis.totalTurnoverByCurrency);

  const filteredSymbols = useMemo(() => {
    const list = diagnosis.symbolRows.filter((row) => {
      if (filter === "option") return row.optionFills > 0;
      if (filter === "stock") return row.stockFills > 0;
      return true;
    });
    const sorted = [...list].sort((a: SymbolMonthlyRow, b: SymbolMonthlyRow) => {
      if (sortBy === "turnover") return b.turnover - a.turnover;
      if (sortBy === "fee") return b.totalFee - a.totalFee;
      if (sortBy === "pnl") {
        const av = a.netPnl ?? a.grossPnl ?? Number.NEGATIVE_INFINITY;
        const bv = b.netPnl ?? b.grossPnl ?? Number.NEGATIVE_INFINITY;
        return bv - av;
      }
      return b.totalFills - a.totalFills || b.turnover - a.turnover;
    });
    return sorted;
  }, [diagnosis.symbolRows, filter, sortBy]);

  return (
    <section className="mb-5 rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
      {/* 全部月份一键点击切换条 */}
      <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3.5 dark:border-gray-700 dark:bg-gray-900/60">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
            <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            点击任意月份立即查看当月整体复盘数据
          </span>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">
            绿点 = 已有月度报告 · 点击即切换
          </span>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="所有月份快选">
          {availableMonths.map((item) => {
            const active = item.month === month;
            const dotColor =
              item.jobStatus === "completed"
                ? "bg-emerald-500"
                : item.jobStatus === "failed"
                  ? "bg-rose-500"
                  : "bg-gray-300 dark:bg-gray-600";
            return (
              <button
                key={item.month}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={busy}
                onClick={() => onSelectMonth(item.month)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-gray-200 bg-white text-gray-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-blue-500 dark:hover:bg-gray-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${active ? "bg-white" : dotColor}`}
                />
                {item.month}
              </button>
            );
          })}
        </div>
      </div>

      {/* 标题与一键核算按钮 */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
            <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            {month} 月度整体复盘
            {loading && (
              <span className="text-xs font-normal text-blue-600 dark:text-blue-400">
                读取中…
              </span>
            )}
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            自动按底层正股归组本月全部实盘成交（含期权 Call/Put 解析、成交总额、手续费、FIFO 盈亏与单标的月度点评）；缺失费用绝不补零
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleGenerateAiPack()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI 月度诊断包
          </button>
          {onGenerateReport && (
            <button
              type="button"
              disabled={busy}
              onClick={onGenerateReport}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Calculator className="h-3.5 w-3.5" />
              {hasReport ? "刷新/复算本月月报" : "一键核算本月盈亏"}
            </button>
          )}
        </div>
      </div>

      {/* AI 月度诊断包预览抽屉 */}
      {aiPrompt && (
        <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs dark:border-indigo-800/80 dark:bg-indigo-950/30">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {copiedAi
                ? "已复制本月 AI 诊断数据包到剪贴板！打开 Gemini 网页端或 Antigravity 按 Cmd+V 即可深度诊断"
                : "已生成本月 AI 诊断数据包（请点击右侧复制）"}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(aiPrompt);
                  setCopiedAi(ok);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:bg-gray-800 dark:text-indigo-300"
              >
                {copiedAi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedAi ? "已复制" : "复制内容"}
              </button>
              <a
                href="https://gemini.google.com/app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                打开 Gemini 网页端
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => setAiPrompt("")}
                className="rounded-md bg-transparent px-2 py-1 text-[11px] text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              >
                收起
              </button>
            </div>
          </div>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded border border-indigo-200/70 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            {aiPrompt}
          </pre>
        </div>
      )}

      {/* 4 项核心经营总览卡 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            本月成交结构（期权 / 正股）
          </div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {totalFills} 笔
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            期权 {diagnosis.optionFillCount}（C {diagnosis.callFillCount} · P{" "}
            {diagnosis.putFillCount}）· 正股 {diagnosis.stockFillCount}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            本月成交总额（含期权权利金）
          </div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {turnoverEntries.length > 0
              ? fmtMoney(turnoverEntries[0][1], turnoverEntries[0][0])
              : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            涉及 {diagnosis.symbolRows.length} 只底层标的（期权按100股/张估算）
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            本月发生手续费
          </div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {feeEntries.length > 0
              ? fmtMoney(feeEntries[0][1].amount, feeEntries[0][0])
              : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            {feeEntries.length > 0
              ? feeEntries[0][1].missing > 0
                ? `另有 ${feeEntries[0][1].missing} 笔待核费用`
                : `已完整覆盖全部 ${totalFills} 笔成交`
              : "尚无成交费用记录"}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            纪律与事前立案率
          </div>
          <div className="mt-1 text-xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {diagnosis.totalCases} 笔立案
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            信号率 {diagnosis.totalCases ? `${signalRate}%` : "—"} · 复盘率{" "}
            {diagnosis.totalCases ? `${reviewRate}%` : "—"}
          </div>
        </div>
      </div>

      {/* 本月原币已实现盈亏摘要 */}
      {reportSummaries.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {reportSummaries.map((s) => (
            <div
              key={s.account + s.currency}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50/70 px-3.5 py-2.5 text-xs dark:border-gray-700 dark:bg-gray-900/40"
            >
              <div>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {s.account} · {s.currency}
                </span>
                <span className="ml-2 text-gray-500 dark:text-gray-400">
                  已实现毛 {fmtAmt(s.gross, s.currency)} · 费用{" "}
                  {fmtAmt(s.fee, s.currency)}
                </span>
              </div>
              <strong
                className={`tabular-nums ${
                  s.net?.startsWith("-")
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                已实现净盈亏 {fmtAmt(s.net, s.currency)}
              </strong>
            </div>
          ))}
        </div>
      ) : (
        totalFills > 0 &&
        !hasReport && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/30 dark:text-blue-200">
            <span>
              本月已有 <strong>{totalFills}</strong> 笔实盘成交，尚未生成 FIFO 盈亏草稿；点击右上角「一键核算本月盈亏」即可查看已实现净盈亏。
            </span>
          </div>
        )
      )}

      {/* 本月实盘标的汇总表（按底层正股归组 + 成交总额 + 一句月度点评） */}
      <div className="mt-5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              本月实盘标的汇总（按底层正股自动归组，共 {filteredSymbols.length} 只）
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              点击任意标的左侧箭头可展开该标的下的具体期权合约与买卖均价；右侧「一句月度点评」输入即自动保存在本机
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs dark:border-gray-700 dark:bg-gray-900">
              {(
                [
                  ["all", "全部"],
                  ["option", "仅期权"],
                  ["stock", "仅正股"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    filter === k
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-transparent text-gray-600 hover:bg-gray-200/70 hover:text-gray-900 dark:bg-transparent dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              aria-label="标的排序方式"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
            >
              <option value="fills">按成交笔数</option>
              <option value="turnover">按成交总额</option>
              <option value="fee">按手续费</option>
              <option value="pnl">按已实现盈亏</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-700/60 dark:text-gray-300">
              <tr>
                <th className="px-3 py-2.5 font-medium">底层标的</th>
                <th className="px-3 py-2.5 font-medium">成交结构（期权 / 正股）</th>
                <th className="px-3 py-2.5 font-medium">本月成交总额</th>
                <th className="px-3 py-2.5 font-medium">本月手续费</th>
                <th className="px-3 py-2.5 font-medium">已实现净盈亏</th>
                <th className="min-w-[210px] px-3 py-2.5 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <MessageSquareText className="h-3.5 w-3.5" />
                    一句月度点评
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {filteredSymbols.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-gray-400 dark:text-gray-500"
                  >
                    {totalFills === 0
                      ? "本月暂无已同步的实盘成交。可点击上方其他月份查看历史数据，或前往左侧「富途同步与导入」拉取本月成交。"
                      : "当前筛选条件下无匹配标的。"}
                  </td>
                </tr>
              ) : (
                filteredSymbols.map((row) => {
                  const rowKey = `${row.underlying}::${row.currency}`;
                  const isOpen = Boolean(expanded[rowKey]);
                  const noteVal = notes[rowKey] ?? "";
                  const pnlColor =
                    row.netPnl === null
                      ? "text-gray-500 dark:text-gray-400"
                      : row.netPnl < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : row.netPnl > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-gray-700 dark:text-gray-300";

                  return (
                    <Fragment key={rowKey}>
                      <tr className="hover:bg-gray-50/80 dark:hover:bg-gray-700/30">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpand(rowKey)}
                            aria-expanded={isOpen}
                            className="inline-flex items-center gap-1.5 rounded bg-transparent p-0 text-left font-bold text-gray-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                          >
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-gray-400" />
                            )}
                            <span>{row.underlying}</span>
                          </button>
                          <div className="pl-5 text-[11px] text-gray-500 dark:text-gray-400">
                            {row.contractCount > 0
                              ? `${row.contractCount} 个期权合约`
                              : "正股"}
                            {row.currency !== "USD" ? ` · ${row.currency}` : ""}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-200">
                          <div>
                            共 <strong>{row.totalFills}</strong> 笔
                          </div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400">
                            {row.optionFills > 0 && (
                              <span>
                                期权 {row.optionFills}（C {row.callFills} · P{" "}
                                {row.putFills}）
                              </span>
                            )}
                            {row.optionFills > 0 && row.stockFills > 0 && " · "}
                            {row.stockFills > 0 && (
                              <span>正股 {row.stockFills}</span>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 font-medium tabular-nums text-gray-900 dark:text-white">
                          {fmtMoney(row.turnover, row.currency)}
                        </td>

                        <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-200">
                          <div>{fmtMoney(row.totalFee, row.currency)}</div>
                          {row.missingFeeCount > 0 && (
                            <div className="text-[11px] text-amber-600 dark:text-amber-400">
                              缺 {row.missingFeeCount} 笔费用
                            </div>
                          )}
                        </td>

                        <td className={`px-3 py-2.5 font-semibold tabular-nums ${pnlColor}`}>
                          {row.netPnl !== null ? (
                            <>
                              <div>{fmtSignedMoney(row.netPnl, row.currency)}</div>
                              {row.grossPnl !== null && (
                                <div className="text-[11px] font-normal text-gray-500 dark:text-gray-400">
                                  毛 {fmtSignedMoney(row.grossPnl, row.currency)}
                                </div>
                              )}
                            </>
                          ) : row.grossPnl !== null ? (
                            <>
                              <div>毛 {fmtSignedMoney(row.grossPnl, row.currency)}</div>
                              <div className="text-[11px] font-normal text-amber-600 dark:text-amber-400">
                                缺费用待核净额
                              </div>
                            </>
                          ) : (
                            <span className="font-normal text-gray-400 dark:text-gray-500">
                              {hasReport ? "未平仓/缺期初" : "点上方一键核算"}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={noteVal}
                              onChange={(e) => updateNote(rowKey, e.target.value)}
                              aria-label={`${row.underlying} 月度点评`}
                              placeholder="写一句本月复盘点评（自动保存）"
                              className="w-full rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500"
                            />
                            {savedKey === rowKey && noteVal.trim() !== "" && (
                              <span className="shrink-0 text-[10px] text-emerald-600 dark:text-emerald-400">
                                已存
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-gray-50/90 dark:bg-gray-900/50">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="mb-1.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                              {row.underlying} 本月具体合约与进出明细（共{" "}
                              {row.contracts.length} 项）
                            </div>
                            <div className="overflow-x-auto rounded border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                              <table className="w-full text-left text-[11px]">
                                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-700/50 dark:text-gray-300">
                                  <tr>
                                    <th className="px-2.5 py-1.5 font-medium">合约 / 品种</th>
                                    <th className="px-2.5 py-1.5 font-medium">买 / 卖笔数</th>
                                    <th className="px-2.5 py-1.5 font-medium">累计张数/股数</th>
                                    <th className="px-2.5 py-1.5 font-medium">成交均价</th>
                                    <th className="px-2.5 py-1.5 font-medium">成交总额</th>
                                    <th className="px-2.5 py-1.5 font-medium">手续费</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                  {row.contracts.map((c) => (
                                    <tr key={c.symbol}>
                                      <td className="px-2.5 py-1.5 font-medium text-gray-900 dark:text-white">
                                        {c.displayLabel}
                                        <span className="ml-1.5 font-mono text-[10px] text-gray-400">
                                          {c.symbol}
                                        </span>
                                      </td>
                                      <td className="px-2.5 py-1.5 tabular-nums text-gray-700 dark:text-gray-300">
                                        买 {c.buyCount} / 卖 {c.sellCount}（共 {c.totalFills} 笔）
                                      </td>
                                      <td className="px-2.5 py-1.5 tabular-nums text-gray-700 dark:text-gray-300">
                                        {c.totalQty} {c.isOption ? "张" : "股"}
                                      </td>
                                      <td className="px-2.5 py-1.5 tabular-nums text-gray-700 dark:text-gray-300">
                                        {fmtMoney(c.avgPrice, c.currency)}
                                      </td>
                                      <td className="px-2.5 py-1.5 tabular-nums text-gray-900 dark:text-white">
                                        {fmtMoney(c.turnover, c.currency)}
                                      </td>
                                      <td className="px-2.5 py-1.5 tabular-nums text-gray-700 dark:text-gray-300">
                                        {fmtMoney(c.totalFee, c.currency)}
                                        {c.missingFeeCount > 0 && (
                                          <span className="ml-1 text-amber-600 dark:text-amber-400">
                                            (缺{c.missingFeeCount})
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 分策略战绩表：有立案自动展开，0 立案折叠不占屏 */}
      <details
        className="mt-5 rounded-lg border border-gray-200 bg-gray-50/50 p-3 dark:border-gray-700 dark:bg-gray-900/30"
        open={diagnosis.strategyRows.length > 0}
      >
        <summary className="cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-200">
          分策略战绩统计（基于「开仓决策」事前立案，本月 {diagnosis.totalCases} 笔）
        </summary>
        <div className="mt-3 overflow-x-auto rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-700/60 dark:text-gray-300">
              <tr>
                <th className="px-3 py-2.5 font-medium">策略</th>
                <th className="px-3 py-2.5 font-medium">立案 / 已关联 / 已复盘</th>
                <th className="px-3 py-2.5 font-medium">胜 / 负</th>
                <th className="px-3 py-2.5 font-medium">已归属毛盈亏</th>
                <th className="px-3 py-2.5 font-medium">已归属净盈亏</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {diagnosis.strategyRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-5 text-center text-gray-400 dark:text-gray-500"
                  >
                    本月尚无「开仓决策」事前立案记录。后续在左侧「开仓决策」保存立案并关联成交后，这里会自动按策略统计胜率与盈亏。
                  </td>
                </tr>
              ) : (
                diagnosis.strategyRows.map((row) => (
                  <tr
                    key={row.strategyCode}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700/40"
                  >
                    <td className="px-3 py-2.5 font-semibold text-gray-900 dark:text-white">
                      {row.label}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-300">
                      {row.cases} / {row.linkedCases} / {row.reviewedCases}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-300">
                      {row.wins} 胜 · {row.losses} 负
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-300">
                      {row.grossTotal === 0 && row.linkedCases === 0
                        ? "未归属"
                        : `${row.grossTotal.toFixed(2)} ${row.currency}`}
                    </td>
                    <td className="px-3 py-2.5 font-semibold tabular-nums text-gray-900 dark:text-white">
                      {row.netTotal === null
                        ? "未核算/缺费用"
                        : `${row.netTotal.toFixed(2)} ${row.currency}`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
