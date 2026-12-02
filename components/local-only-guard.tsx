/* eslint-disable @next/next/no-html-link-for-pages */
import React from "react";
import { ArrowLeft, Shield } from "lucide-react";

export function LocalOnlyGuard({ title }: { title: string }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <section className="rounded-xl border border-gray-200 bg-white p-6 text-center shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400">
          <Shield className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">
          「{title}」仅限本机工作台使用
        </h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          当前为 FearDesk 云端看板模式。为保护个人交易记录、交割单与券商只读接口安全，开仓决策、复盘总览、交易规则与本机监控仅在本机 Mac 工作台开放。
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <a
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回市场总览
          </a>
          <a
            href="/reports"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
          >
            查看收盘日报
          </a>
        </div>
      </section>
    </main>
  );
}
