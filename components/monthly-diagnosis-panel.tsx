"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import type { MonthlyDiagnosis } from "@/lib/monthly-review";

export function MonthlyDiagnosisPanel({
  month,
  diagnosis,
}: {
  month: string;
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
      <div className="mb-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
          <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          {month} 月度整体复盘诊断（期权 / 正股 & 分策略战绩）
        </h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          自动汇总当月开仓档案、已归属盈亏与纪律执行情况；缺失费用不补零，真实反映各策略表现
        </p>
      </div>

      {/* 4 项核心总览卡 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">本月立案（期权 / 正股）</div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {diagnosis.totalCases} 笔
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            期权 {diagnosis.optionCaseCount} · 正股 {diagnosis.stockCaseCount}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">本月成交（期权 / 正股）</div>
          <div className="mt-1 text-xl font-bold text-gray-900 tabular-nums dark:text-white">
            {diagnosis.optionFillCount + diagnosis.stockFillCount} 笔
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            期权 {diagnosis.optionFillCount} · 正股 {diagnosis.stockFillCount}
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">事前按信号立案率</div>
          <div className="mt-1 text-xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {diagnosis.totalCases ? `${signalRate}%` : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            {diagnosis.signalBackedCases}/{diagnosis.totalCases} 笔带信号快照
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60">
          <div className="text-[11px] text-gray-500 dark:text-gray-400">平仓对照复盘率</div>
          <div className="mt-1 text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {diagnosis.totalCases ? `${reviewRate}%` : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            已完成 {diagnosis.reviewedCases}/{diagnosis.totalCases} 笔复盘
          </div>
        </div>
      </div>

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
                    className="px-4 py-6 text-center text-gray-400 dark:text-gray-500"
                  >
                    本月尚无策略立案记录。在「开仓决策 · 期权向导」保存开仓档案并关联成交后，这里会自动生成分策略胜率与盈亏排行。
                  </td>
                </tr>
              ) : (
                diagnosis.strategyRows.map((row) => (
                  <tr key={row.strategyCode} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                    <td className="px-3 py-2.5 font-semibold text-gray-900 dark:text-white">
                      {row.label}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-gray-700 dark:text-gray-300">
                      {row.cases} / {row.linkedCases} / {row.reviewedCases}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      <span className="text-rose-600 dark:text-rose-400">{row.wins} 胜</span>
                      {" / "}
                      <span className="text-emerald-600 dark:text-emerald-400">{row.losses} 负</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-gray-900 dark:text-gray-100">
                      {row.grossTotal.toFixed(2)} {row.currency}
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-gray-900 dark:text-gray-100">
                      {row.netTotal === null ? "未知（缺费用）" : `${row.netTotal.toFixed(2)} ${row.currency}`}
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
