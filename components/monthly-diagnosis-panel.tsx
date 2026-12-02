"use client";

import React from "react";
import { BarChart3, Calendar, Calculator } from "lucide-react";
import type { MonthlyDiagnosis } from "@/lib/monthly-review";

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

const fmtAmt = (v: string | null | undefined, c = "USD") =>
  v == null ? "未知" : `${v} ${c}`;

export function MonthlyDiagnosisPanel({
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
  const signalRate =
    diagnosis.totalCases > 0
      ? Math.round((diagnosis.signalBackedCases / diagnosis.totalCases) * 100)
      : 0;
  const reviewRate =
    diagnosis.totalCases > 0
      ? Math.round((diagnosis.reviewedCases / diagnosis.totalCases) * 100)
      : 0;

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
            {month} 月度整体复盘诊断（期权 / 正股 &amp; 分策略战绩）
            {loading && (
              <span className="text-xs font-normal text-blue-600 dark:text-blue-400">
                读取中…
              </span>
            )}
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            自动汇总当月开仓档案、成交结构、已归属盈亏与纪律执行情况；缺失费用不补零，真实反映各策略表现
          </p>
        </div>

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

      {/* 4 项核心总览卡 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            本月立案（期权 / 正股）
          </div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {diagnosis.totalCases} 笔
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            期权 {diagnosis.optionCaseCount} · 正股 {diagnosis.stockCaseCount}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            本月成交（期权 / 正股）
          </div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {diagnosis.optionFillCount + diagnosis.stockFillCount} 笔
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            期权 {diagnosis.optionFillCount} · 正股 {diagnosis.stockFillCount}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            事前按信号立案率
          </div>
          <div className="mt-1 text-xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {diagnosis.totalCases ? `${signalRate}%` : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            {diagnosis.signalBackedCases}/{diagnosis.totalCases} 笔带信号快照
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">
            平仓对照复盘率
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {diagnosis.totalCases ? `${reviewRate}%` : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            已完成 {diagnosis.reviewedCases}/{diagnosis.totalCases} 笔复盘
          </div>
        </div>
      </div>

      {/* 本月原币已实现盈亏摘要 */}
      {reportSummaries.length > 0 && (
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
                净盈亏 {fmtAmt(s.net, s.currency)}
              </strong>
            </div>
          ))}
        </div>
      )}

      {/* 分策略战绩表 */}
      <div className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          分策略战绩统计
        </h3>
        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-700/60 dark:text-gray-300">
              <tr>
                <th className="px-3 py-2.5 font-medium">策略</th>
                <th className="px-3 py-2.5 font-medium">
                  立案 / 已关联 / 已复盘
                </th>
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
                    className="px-4 py-6 text-center text-gray-400 dark:text-gray-500"
                  >
                    本月尚无策略立案记录。在「开仓决策」保存立案并关联成交后，这里会自动按策略统计胜率与盈亏。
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
      </div>
    </section>
  );
}
