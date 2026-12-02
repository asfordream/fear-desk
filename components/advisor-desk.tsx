"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, ChevronUp } from "lucide-react";
import {
  OptionAdvisor,
  type AdvisorDraftPayload,
  type WatchRuleItem,
} from "@/components/option-advisor";

export default function AdvisorDesk() {
  const [space, setSpace] = useState<"live" | "demo">("live");
  const [csrf, setCsrf] = useState("");
  const [locked, setLocked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [initialSymbol, setInitialSymbol] = useState("NVDA");
  const [watchRules, setWatchRules] = useState<WatchRuleItem[]>([]);
  const [error, setError] = useState("");
  const [showGuide, setShowGuide] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    caseId: string;
    space: "live" | "demo";
    text: string;
  } | null>(null);

  const api = useCallback(
    async <T,>(path: string, payload?: unknown): Promise<T> => {
      const r = await fetch("/api/review/v1/" + path, {
        method: payload === undefined ? "GET" : "POST",
        credentials: "same-origin",
        headers:
          payload === undefined
            ? {}
            : { "content-type": "application/json", "x-review-csrf": csrf },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      const body = (await r.json()) as {
        data: T;
        error?: { message?: string };
      };
      if (!r.ok) {
        if (r.status === 401) setLocked(true);
        throw new Error(body.error?.message ?? "请求失败");
      }
      return body.data;
    },
    [csrf]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const sp = new URLSearchParams(window.location.search);
      const sym = sp.get("symbol");
      if (sym && active) setInitialSymbol(sym.toUpperCase());
      const spParam = sp.get("space");
      if ((spParam === "demo" || spParam === "live") && active) {
        setSpace(spParam);
      }
      const key = new URLSearchParams(window.location.hash.slice(1)).get(
        "local"
      );
      if (key) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      try {
        const r = await fetch("/api/review/v1/session", {
          method: key ? "POST" : "GET",
          credentials: "same-origin",
          headers: key ? { "content-type": "application/json" } : {},
          body: key ? JSON.stringify({ capability: key }) : undefined,
        });
        const b = (await r.json()) as {
          data: { csrf: string };
          error?: { message?: string };
        };
        if (!r.ok) {
          throw new Error(
            b.error?.message ?? "请确认本机 5191/18761 服务运行正常"
          );
        }
        if (active) {
          setCsrf(b.data.csrf);
          setLocked(false);
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "连接本机账本服务失败");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (locked) return;
    let active = true;
    const t = setTimeout(() => {
      void api<{ rules: WatchRuleItem[] }>("live/watch-rules")
        .then((res) => {
          if (active) setWatchRules(res.rules ?? []);
        })
        .catch(() => {
          // ignore if watch-rules unavailable
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [locked, api]);

  const saveAdvisorCase = async (payload: AdvisorDraftPayload) => {
    setBusy(true);
    setError("");
    setSavedBanner(null);
    try {
      let savedSigId: string | null = null;
      const latest = payload.signalSnapshot?.latest;
      if (latest) {
        const sig = {
          identity: {
            provider: "futu",
            market: "US",
            asset_type: payload.assetType,
            symbol: "US." + payload.symbol,
          },
          source: "FearDesk · 期权决策向导快照",
          source_ref: `/stocks/${payload.symbol}`,
          generated_at:
            payload.signalSnapshot?.updated_at ?? new Date().toISOString(),
          data_at: latest.date,
          data_time_precision: "day",
          market_timezone: "America/New_York",
          rule_version: String(latest.version),
          trigger: `${payload.branchLabel} → ${payload.strategyName}`,
          indicators: {
            fear: { value: String(latest.score ?? "未知"), unit: "points" },
          },
          content: {
            latest,
            earningsInfo: payload.signalSnapshot?.earningsInfo,
          },
        };
        const s = await api<{ id: string }>(`${space}/signals`, {
          idempotency_key: crypto.randomUUID(),
          signal: sig,
        });
        savedSigId = s.id;
      }

      const checkedNames = watchRules
        .filter((r) => payload.checkedWatchRuleIds.includes(r.id))
        .map((r) => r.title);

      const newPlan = {
        identity: {
          provider: "futu",
          market: "US",
          asset_type: payload.assetType,
          symbol: "US." + payload.symbol,
        },
        account: payload.account,
        strategy: payload.strategyCode,
        direction: payload.direction,
        thesis:
          payload.thesis +
          (payload.spreadSummary
            ? `\n【五格算账】${payload.spreadSummary}`
            : "") +
          (checkedNames.length
            ? `\n【已核对规则(${checkedNames.length})】${checkedNames.join("；")}`
            : "") +
          (payload.aiFeedback
            ? `\n【AI 开仓前挑刺】${payload.aiFeedback}`
            : ""),
        expectation: payload.expectation,
        holding_period: payload.holdingPeriod,
        quantity: payload.quantity,
        quantity_unit: payload.assetType === "OPTION" ? "contracts" : "shares",
        price_basis: latest ? `现价 $${latest.price.toFixed(2)}` : "手工记录",
        budget_currency: "USD",
        max_loss: payload.maxLoss,
        invalidation: payload.stopLoss,
        take_profit: payload.takeProfit,
        stop_loss: payload.stopLoss,
        exit_plan: payload.exitPlan,
      };

      const c = await api<{ id: string }>(`${space}/cases`, {
        idempotency_key: crypto.randomUUID(),
        plan: newPlan,
        signal_id: savedSigId,
      });

      setSavedBanner({
        caseId: c.id,
        space,
        text: `已保存「${payload.symbol} · ${payload.strategyName.split("（")[0]}」开仓档案（已定格当时信号与规则核对）。`,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存开仓档案失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="review-page">
      <div className="review-workspace">
        <div className="review-heading">
          <div>
            <p className="review-eyebrow">PRE-TRADE DECISION · 事前开仓决策</p>
            <h1>开仓决策</h1>
            <p>
              先看恐慌信号与财报窗口，再过三闸门、选期权策略、五格算账并核对规则，立案后自动归档至复盘总览。
            </p>
          </div>
          <div className="review-actions flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              aria-expanded={showGuide}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
            >
              {showGuide ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  收起使用说明
                </>
              ) : (
                <>
                  <BookOpen className="h-3.5 w-3.5" />
                  使用说明
                </>
              )}
            </button>
            <select
              aria-label="写入空间"
              disabled={busy}
              value={space}
              onChange={(e) => setSpace(e.target.value as "live" | "demo")}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="live">写入：真实 · 本人资料</option>
              <option value="demo">写入：示例演练</option>
            </select>
            <a
              href="/review"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              前往复盘总览
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {showGuide && (
          <section
            aria-label="开仓决策使用说明"
            className="mb-5 rounded-lg border border-blue-200 bg-blue-50/60 p-4 text-xs leading-relaxed text-gray-700 dark:border-blue-800/80 dark:bg-blue-950/30 dark:text-gray-200"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-blue-900 dark:text-blue-200">
                📖 开仓决策 4 步实战指南（盘前/下单前 2 分钟自检，遵循《S1 期权进阶课》）
              </div>
              <span className="text-[11px] text-blue-700 dark:text-blue-300">
                先过滤不该做的单，再把该做的单锁进档案留给平仓复盘
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-blue-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/90">
                <div className="mb-1 font-semibold text-gray-900 dark:text-white">
                  ① 信号定位与前置三闸门（决定“能不能做”）
                </div>
                <ul className="list-disc space-y-1 pl-4 text-gray-600 dark:text-gray-300">
                  <li>点「击球区快捷选股」、下拉 47 只观察池或手输代码点「读取信号」。</li>
                  <li>重点看 <strong>恐慌分（≥75 击球区）</strong> 与 <strong>近期财报日</strong>。</li>
                  <li>核对 4 项闸门（流动性、IV 可读、到期前无财报、亏得起/能讲清）；<strong>任意一项不满足请取消勾选，系统将自动拦截为「不交易」</strong>。</li>
                </ul>
              </div>

              <div className="rounded-lg border border-blue-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/90">
                <div className="mb-1 font-semibold text-gray-900 dark:text-white">
                  ② 期权策略决策树（决定“用什么策略”）
                </div>
                <ul className="list-disc space-y-1 pl-4 text-gray-600 dark:text-gray-300">
                  <li>依次选择 <strong>Q1 是否有正股底仓</strong> 与 <strong>Q2 方向与左右侧标尺</strong>。</li>
                  <li>右侧企稳无正股 → <strong>Bull Put Spread（牛差主力）</strong>；愿接货 → <strong>CSP / Wheel 轮子</strong>；左侧恐慌 → <strong>正股分批 DCA</strong>；有正股 → <strong>Covered Call</strong>。</li>
                  <li>开仓前务必核对卡片右下角红色框的 <strong>红线与禁区</strong>。</li>
                </ul>
              </div>

              <div className="rounded-lg border border-blue-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/90">
                <div className="mb-1 font-semibold text-gray-900 dark:text-white">
                  ③ 价差盈亏比五格计算卡（决定“划不划算”）
                </div>
                <ul className="list-disc space-y-1 pl-4 text-gray-600 dark:text-gray-300">
                  <li>照着富途期权链填入：卖腿/买腿行权价、净权利金、张数、到期天数（DTE）。</li>
                  <li>自动测算最大亏损（建议单笔 ≤ 账户 1%–2%）、盈亏平衡安全垫、ROC 与保本胜率。</li>
                  <li><strong>50%–65% 为健康甜蜜带</strong>；触发 <strong>≥75% 禁区</strong>（赢小亏大赌命单）请果断换组合或放弃。</li>
                </ul>
              </div>

              <div className="rounded-lg border border-blue-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/90">
                <div className="mb-1 font-semibold text-gray-900 dark:text-white">
                  ④ 联动规则检查 &amp; 开仓立案（留存证据）
                </div>
                <ul className="list-disc space-y-1 pl-4 text-gray-600 dark:text-gray-300">
                  <li>逐条勾选左侧「交易规则（/rules）」里的启用规则，避免情绪化下单。</li>
                  <li>填写开仓理由与止盈/止损计划（五格算账与已勾规则会自动附带进理由）。</li>
                  <li>点「保存开仓档案」定格当时信号快照；以后平仓时到 <strong>复盘总览</strong> 同步富途成交，一一对照复盘并一键提炼新规则回写 `/rules`。</li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {error && (
          <div className="review-error" role="alert">
            {error}
          </div>
        )}

        {savedBanner && (
          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"
            role="status"
          >
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {savedBanner.text}
            </span>
            <a
              href={`/review?case=${encodeURIComponent(savedBanner.caseId)}&space=${savedBanner.space}`}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              去复盘总览查看该档案
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {locked ? (
          <section className="review-panel">
            <h2>正在连接本机账本服务…</h2>
            <p>
              如长时间未就绪，请确认本机 <code>5191 / 18761</code> 服务正常运行。
            </p>
          </section>
        ) : (
          <OptionAdvisor
            initialSymbol={initialSymbol}
            watchRules={watchRules}
            busy={busy}
            onSaveCase={saveAdvisorCase}
          />
        )}
      </div>
    </main>
  );
}
