"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { buildAdvisorAiPrompt, copyTextToClipboard } from "@/lib/ai-prompts";
import {
  calcSpreadMetrics,
  evaluateOptionTree,
  STRATEGY_CATALOG,
  type DirectionView,
  type HoldingState,
  type StockIntent,
  type StrategyKey,
} from "@/lib/option-advisor";

export interface WatchRuleItem {
  id: string;
  title: string;
  kind: "drop" | "manual";
  enabled: number;
  text: string;
}

interface StockSignalPreview {
  symbol: string;
  name?: string;
  latest?: {
    date: string;
    score: number | null;
    price: number;
    form: string;
    assessment: string;
    version: string;
  };
  earningsInfo?: {
    date?: string | null;
    status?: string;
  } | null;
  eventDate?: string | null;
  updated_at?: string;
}

export interface AdvisorDraftPayload {
  symbol: string;
  strategyKey: StrategyKey;
  strategyCode: string;
  strategyName: string;
  direction: "LONG" | "SHORT" | "NEUTRAL";
  assetType: "OPTION" | "STOCK";
  account: string;
  thesis: string;
  expectation: string;
  holdingPeriod: string;
  quantity: string;
  maxLoss: string;
  takeProfit: string;
  stopLoss: string;
  exitPlan: string;
  branchLabel: string;
  checkedWatchRuleIds: string[];
  spreadSummary?: string;
  aiFeedback?: string;
  signalSnapshot?: StockSignalPreview | null;
}

interface WatchlistOption {
  symbol: string;
  name?: string;
  score: number | null;
}

export function OptionAdvisor({
  initialSymbol,
  watchRules,
  busy,
  onSaveCase,
}: {
  initialSymbol?: string;
  watchRules: WatchRuleItem[];
  busy: boolean;
  onSaveCase: (payload: AdvisorDraftPayload) => Promise<void>;
}) {
  const [symbol, setSymbol] = useState((initialSymbol || "NVDA").toUpperCase());
  const [watchlist, setWatchlist] = useState<WatchlistOption[]>([]);
  const [stock, setStock] = useState<StockSignalPreview | null>(null);
  const [loadingStock, setLoadingStock] = useState(false);
  const [stockError, setStockError] = useState("");

  // Decision tree state
  const [holding, setHolding] = useState<HoldingState>("no_stock");
  const [stockIntent, setStockIntent] = useState<StockIntent>("enhance");
  const [direction, setDirection] = useState<DirectionView>("bullish_right");
  const [liquidityOk, setLiquidityOk] = useState(true);
  const [ivReadable, setIvReadable] = useState(true);
  const [noEarningsBeforeExpiry, setNoEarningsBeforeExpiry] = useState(true);
  const [riskAcceptable, setRiskAcceptable] = useState(true);
  const [cspUnderstand, setCspUnderstand] = useState(true);
  const [cspCashSecured, setCspCashSecured] = useState(true);
  const [cspTrulyCheap, setCspTrulyCheap] = useState(true);
  const [ccIvHigh, setCcIvHigh] = useState(true);
  const [ccNoBigRally, setCcNoBigRally] = useState(true);
  const [ccAcceptAssign, setCcAcceptAssign] = useState(true);
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyKey | null>(null);

  // 5-box spread calculator
  const [shortStrike, setShortStrike] = useState("150");
  const [shortPremium, setShortPremium] = useState("6.2");
  const [longStrike, setLongStrike] = useState("140");
  const [longPremium, setLongPremium] = useState("3.0");
  const [contracts, setContracts] = useState("1");

  // Streamlined opening record
  const [account, setAccount] = useState("futu-us-main");
  const [thesis, setThesis] = useState("");
  const [holdingPeriod, setHoldingPeriod] = useState("45 DTE");
  const [maxLoss, setMaxLoss] = useState("500");
  const [customExit, setCustomExit] = useState("");
  const [checkedRuleIds, setCheckedRuleIds] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [copiedAi, setCopiedAi] = useState(false);
  const [aiFeedback, setAiFeedback] = useState("");

  const fetchSignal = useCallback(async (rawSym: string) => {
    const clean = rawSym.trim().toUpperCase();
    if (!clean) return;
    setLoadingStock(true);
    setStockError("");
    try {
      const r = await fetch(`/api/stocks/${encodeURIComponent(clean)}`);
      const b = (await r.json()) as { data?: StockSignalPreview; error?: string };
      if (!r.ok || !b.data) {
        setStock(null);
        setStockError(b.error || `观察池中暂未找到 ${clean}，可手工继续立案`);
      } else {
        setStock(b.data);
        const price = b.data.latest?.price;
        if (price && price > 0) {
          const roundedShort = Math.round(price / 5) * 5;
          setShortStrike(String(roundedShort));
          setLongStrike(String(Math.max(5, roundedShort - 10)));
        }
        const earnDate = b.data.earningsInfo?.date ?? b.data.eventDate;
        if (earnDate) {
          const diffDays = (Date.parse(earnDate) - Date.now()) / 86400000;
          if (diffDays >= 0 && diffDays <= 45) {
            setNoEarningsBeforeExpiry(false);
          } else {
            setNoEarningsBeforeExpiry(true);
          }
        }
      }
    } catch {
      setStockError("拉取 FearDesk 信号失败，可手工继续立案");
    } finally {
      setLoadingStock(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSignal(initialSymbol || "NVDA");
      void fetch("/api/desk")
        .then((r) => r.json())
        .then((raw) => {
          const b = raw as {
            data?: Array<{ symbol: string; name?: string; latest?: { score?: number | null } }>;
          };
          const rows = (b.data ?? [])
            .map((x) => ({
              symbol: x.symbol,
              name: x.name,
              score: x.latest?.score ?? null,
            }))
            .sort((a, b2) => (b2.score ?? -1) - (a.score ?? -1));
          setWatchlist(rows);
        })
        .catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [initialSymbol, fetchSignal]);

  const strikeQuickPicks = useMemo(
    () => watchlist.filter((w) => (w.score ?? 0) >= 75).slice(0, 8),
    [watchlist]
  );

  const selectStock = (nextSym: string) => {
    const clean = nextSym.trim().toUpperCase();
    setSymbol(clean);
    void fetchSignal(clean);
  };

  const decision = useMemo(
    () =>
      evaluateOptionTree({
        holding,
        stockIntent,
        direction,
        gates: {
          liquidityOk,
          ivReadable,
          noEarningsBeforeExpiry,
          riskAcceptable,
        },
        cspCheck: {
          understand: cspUnderstand,
          cashSecured: cspCashSecured,
          trulyCheap: cspTrulyCheap,
        },
        ccCheck: {
          ivHigh: ccIvHigh,
          noBigRally: ccNoBigRally,
          acceptAssignment: ccAcceptAssign,
        },
      }),
    [
      holding,
      stockIntent,
      direction,
      liquidityOk,
      ivReadable,
      noEarningsBeforeExpiry,
      riskAcceptable,
      cspUnderstand,
      cspCashSecured,
      cspTrulyCheap,
      ccIvHigh,
      ccNoBigRally,
      ccAcceptAssign,
    ]
  );

  const activeSpec =
    selectedStrategy && STRATEGY_CATALOG[selectedStrategy]
      ? STRATEGY_CATALOG[selectedStrategy]
      : decision.primary;

  const spread = useMemo(
    () =>
      calcSpreadMetrics({
        spot: stock?.latest?.price ?? 0,
        shortStrike: Number(shortStrike),
        shortPremium: Number(shortPremium),
        longStrike: Number(longStrike),
        longPremium: Number(longPremium),
        contracts: Number(contracts),
      }),
    [stock?.latest?.price, shortStrike, shortPremium, longStrike, longPremium, contracts]
  );

  const enabledRules = useMemo(
    () => watchRules.filter((r) => r.enabled),
    [watchRules]
  );

  const toggleRule = (id: string) => {
    setCheckedRuleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerateAiChallenge = async () => {
    const spreadSummary =
      activeSpec.needsSpreadCalc && spread.valid
        ? `卖${shortStrike}P收$${shortPremium}/买${longStrike}P付$${longPremium} ×${contracts}张 | 净Credit $${spread.netCredit.toFixed(2)} (${spread.creditRatioPct.toFixed(1)}%) | 最大亏$${spread.maxLossTotal.toFixed(0)} | 盈亏平衡$${spread.breakeven.toFixed(2)} | 预警线$${spread.alertPrice.toFixed(2)}`
        : undefined;
    const computedMaxLoss =
      activeSpec.needsSpreadCalc && spread.valid
        ? String(Math.round(spread.maxLossTotal))
        : maxLoss || "500";
    const checkedRules = enabledRules
      .filter((r) => checkedRuleIds.includes(r.id))
      .map((r) => r.title);
    const uncheckedRules = enabledRules
      .filter((r) => !checkedRuleIds.includes(r.id))
      .map((r) => r.title);
    const prompt = buildAdvisorAiPrompt({
      symbol: symbol.trim().toUpperCase() || "UNKNOWN",
      price: stock?.latest?.price ?? null,
      fearScore: stock?.latest?.score ?? null,
      form: stock?.latest?.form,
      assessment: stock?.latest?.assessment,
      earningsText:
        stock?.earningsInfo?.date ||
        stock?.earningsInfo?.status ||
        "未知",
      gates: {
        liquidity: liquidityOk,
        ivReadable,
        noEarnings: noEarningsBeforeExpiry,
        baseline: riskAcceptable,
      },
      branchLabel: decision.branchLabel,
      strategyName: activeSpec.name,
      direction: activeSpec.direction,
      holdingPeriod: holdingPeriod.trim() || "45 DTE",
      maxLoss: computedMaxLoss,
      spreadSummary,
      thesis,
      exitPlan: customExit.trim() || activeSpec.defaultExitPlan,
      checkedRules,
      uncheckedRules,
    });
    setAiPrompt(prompt);
    const ok = await copyTextToClipboard(prompt);
    setCopiedAi(ok);
  };

  const handleSave = async () => {
    setSubmitError("");
    if (!symbol.trim()) {
      setSubmitError("请先填写标的代码");
      return;
    }
    if (!thesis.trim()) {
      setSubmitError("请至少写一句本次开仓理由（或跳过理由），方便平仓时对照复盘");
      return;
    }
    const spreadSummary =
      activeSpec.needsSpreadCalc && spread.valid
        ? `卖${shortStrike}P收$${shortPremium}/买${longStrike}P付$${longPremium} ×${contracts}张 | 净Credit $${spread.netCredit.toFixed(2)} (${spread.creditRatioPct.toFixed(1)}%) | 最大亏$${spread.maxLossTotal.toFixed(0)} | 盈亏平衡$${spread.breakeven.toFixed(2)} | 预警线$${spread.alertPrice.toFixed(2)}`
        : undefined;

    const computedMaxLoss =
      activeSpec.needsSpreadCalc && spread.valid
        ? String(Math.round(spread.maxLossTotal))
        : maxLoss || "500";

    await onSaveCase({
      symbol: symbol.trim().toUpperCase(),
      strategyKey: activeSpec.key,
      strategyCode: activeSpec.code,
      strategyName: activeSpec.name,
      direction: activeSpec.direction,
      assetType: activeSpec.assetType,
      account: account.trim() || "futu-us-main",
      thesis: thesis.trim(),
      expectation: `${activeSpec.name} · ${decision.branchLabel}`,
      holdingPeriod: holdingPeriod.trim() || "45 DTE",
      quantity: contracts || "1",
      maxLoss: computedMaxLoss,
      takeProfit: activeSpec.defaultTakeProfit,
      stopLoss: activeSpec.defaultStopLoss,
      exitPlan: customExit.trim() || activeSpec.defaultExitPlan,
      branchLabel: decision.branchLabel,
      checkedWatchRuleIds: checkedRuleIds,
      spreadSummary,
      aiFeedback: aiFeedback.trim() || undefined,
      signalSnapshot: stock,
    });
    setThesis("");
    setCustomExit("");
    setAiFeedback("");
  };

  const earnDate = stock?.earningsInfo?.date ?? stock?.eventDate ?? null;

  return (
    <div className="space-y-5">
      {/* 1. 信号定位与前置三闸门 */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
              <Compass className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              1. 信号定位与前置三闸门（先判环境，再选策略）
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              基于《S1 期权进阶课》决策树：读取 FearDesk 当日恐慌分、形态与财报窗口，开仓前先过三闸门
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {watchlist.length > 0 && (
              <select
                aria-label="从观察池选择股票"
                value={watchlist.some((w) => w.symbol === symbol) ? symbol : ""}
                onChange={(e) => {
                  if (e.target.value) selectStock(e.target.value);
                }}
                className="h-11 max-w-[230px] rounded-lg border border-gray-300 bg-white px-2.5 text-sm font-medium text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                <option value="">从观察池选股 ({watchlist.length})…</option>
                {watchlist.map((w) => (
                  <option key={w.symbol} value={w.symbol}>
                    {w.symbol} {w.score !== null ? `· ${w.score}分` : "· 预热"} {w.name ? `(${w.name.slice(0, 12)})` : ""}
                  </option>
                ))}
              </select>
            )}
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") void fetchSignal(symbol);
              }}
              placeholder="或手输代码"
              className="h-11 w-28 rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 uppercase dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void fetchSignal(symbol)}
              disabled={loadingStock}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingStock ? "animate-spin" : ""}`} />
              读取信号
            </button>
          </div>
        </div>

        {strikeQuickPicks.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              ⚾ 击球区快捷选股：
            </span>
            {strikeQuickPicks.map((w) => (
              <button
                key={w.symbol}
                type="button"
                onClick={() => selectStock(w.symbol)}
                className={`min-h-8 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                  symbol === w.symbol
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                }`}
              >
                {w.symbol} <span className="opacity-80">{w.score}</span>
              </button>
            ))}
          </div>
        )}

        {stockError && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
            {stockError}
          </div>
        )}

        {stock?.latest && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60 sm:grid-cols-5">
            <div>
              <div className="text-[11px] text-gray-500 dark:text-gray-400">标的 / 收盘价</div>
              <div className="mt-0.5 text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                {stock.symbol} · ${stock.latest.price.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 dark:text-gray-400">FearDesk 恐慌分</div>
              <div className="mt-0.5 text-sm font-bold text-rose-600 tabular-nums dark:text-rose-400">
                {stock.latest.score ?? "—"} 分
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 dark:text-gray-400">形态 / 筛选</div>
              <div className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-gray-200">
                {stock.latest.form} · {stock.latest.assessment}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 dark:text-gray-400">行情日期</div>
              <div className="mt-0.5 text-xs font-medium text-gray-700 tabular-nums dark:text-gray-300">
                {stock.latest.date}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 dark:text-gray-400">近期财报日</div>
              <div className="mt-0.5 text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                {earnDate || "未知 / 窗口外"}
              </div>
            </div>
          </div>
        )}

        {/* 三闸门 + 风控底线勾选 */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              checked: liquidityOk,
              set: setLiquidityOk,
              label: "闸门① 流动性好（OI 足 · 点差窄）",
            },
            {
              checked: ivReadable,
              set: setIvReadable,
              label: "闸门② IV 百分位可读（非猜波动）",
            },
            {
              checked: noEarningsBeforeExpiry,
              set: setNoEarningsBeforeExpiry,
              label: "闸门③ 到期日前无财报事件",
            },
            {
              checked: riskAcceptable,
              set: setRiskAcceptable,
              label: "底线：亏得起 · 资金足 · 能讲清",
            },
          ].map((g) => (
            <label
              key={g.label}
              className="!mb-0 flex min-h-11 cursor-pointer !flex-row items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-900/50 dark:text-gray-200"
            >
              <input
                type="checkbox"
                checked={g.checked}
                onChange={(e) => g.set(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{g.label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* 2. 期权策略决策树（两问定结构） */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
          <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          2. 期权策略决策树（含 Wheel 轮子 · 7 大主力结构）
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
              Q1：当前是否持有该标的的正股底仓？
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHolding("no_stock");
                  setSelectedStrategy(null);
                }}
                className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  holding === "no_stock"
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                }`}
              >
                无正股（开新仓 / 收租）
              </button>
              <button
                type="button"
                onClick={() => {
                  setHolding("has_stock");
                  setSelectedStrategy(null);
                }}
                className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  holding === "has_stock"
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                }`}
              >
                有正股（保护 / 增强）
              </button>
            </div>
          </div>

          <div>
            {holding === "has_stock" ? (
              <>
                <div className="mb-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Q2：持有正股的当前诉求？
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStockIntent("enhance");
                      setSelectedStrategy(null);
                    }}
                    className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      stockIntent === "enhance"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                    }`}
                  >
                    门② 增强（Covered Call）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStockIntent("protect");
                      setSelectedStrategy(null);
                    }}
                    className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      stockIntent === "protect"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                    }`}
                  >
                    门① 保护（控下行对冲）
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mb-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Q2：方向判断与左右侧标尺？
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[
                    { id: "bullish_right", label: "看多 · 右侧企稳" },
                    { id: "bullish_left", label: "看多 · 左侧恐慌" },
                    { id: "bullish_want_shares", label: "看好 · 愿接货/轮子" },
                    { id: "bearish", label: "看空 / 对冲" },
                    { id: "unclear", label: "方向不明" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDirection(opt.id as DirectionView);
                        setSelectedStrategy(null);
                      }}
                      className={`min-h-11 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                        direction === opt.id
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* 专项底线复核（仅对应分支显示） */}
        {holding === "no_stock" && direction === "bullish_want_shares" && (
          <div className="mt-4 flex flex-wrap gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs dark:border-blue-800/60 dark:bg-blue-950/40">
            <span className="font-semibold text-blue-800 dark:text-blue-300">
              Sell Put / Wheel 三底线：
            </span>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={cspUnderstand} onChange={(e) => setCspUnderstand(e.target.checked)} />
              看得懂基本面
            </label>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={cspCashSecured} onChange={(e) => setCspCashSecured(e.target.checked)} />
              全额现金担保
            </label>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={cspTrulyCheap} onChange={(e) => setCspTrulyCheap(e.target.checked)} />
              真心觉得便宜愿接货
            </label>
          </div>
        )}

        {holding === "has_stock" && stockIntent === "enhance" && (
          <div className="mt-4 flex flex-wrap gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs dark:border-blue-800/60 dark:bg-blue-950/40">
            <span className="font-semibold text-blue-800 dark:text-blue-300">
              Covered Call 三条件：
            </span>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={ccIvHigh} onChange={(e) => setCcIvHigh(e.target.checked)} />
              IV 百分位偏高
            </label>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={ccNoBigRally} onChange={(e) => setCcNoBigRally(e.target.checked)} />
              短期不指望大涨
            </label>
            <label className="!mb-0 !flex-row inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={ccAcceptAssign} onChange={(e) => setCcAcceptAssign(e.target.checked)} />
              接受按行权价止盈
            </label>
          </div>
        )}

        {/* 推荐策略结果卡片 */}
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-800/70 dark:bg-blue-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                {decision.branchLabel}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-gray-900 dark:text-white">
                  {activeSpec.name}
                </span>
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-900/70 dark:text-blue-200">
                  {activeSpec.badge}
                </span>
              </div>
            </div>

            {decision.alternatives.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-gray-500 dark:text-gray-400">切换同分支备选：</span>
                {[decision.primary, ...decision.alternatives].map((spec) => (
                  <button
                    key={spec.key}
                    type="button"
                    onClick={() => setSelectedStrategy(spec.key)}
                    className={`min-h-8 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      activeSpec.key === spec.key
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                    }`}
                  >
                    {spec.name.split("（")[0]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
            {activeSpec.summary}
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-md bg-white/80 p-2.5 dark:bg-gray-800/80">
              <span className="font-semibold text-gray-900 dark:text-white">参数基准：</span>
              <span className="text-gray-600 dark:text-gray-300">{activeSpec.paramsHint}</span>
            </div>
            <div className="rounded-md bg-rose-50/80 p-2.5 dark:bg-rose-950/40">
              <span className="font-semibold text-rose-700 dark:text-rose-300">红线与禁区：</span>
              <span className="text-rose-700/90 dark:text-rose-300/90">{activeSpec.forbidHint}</span>
            </div>
          </div>

          {decision.warnings.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {decision.warnings.map((w) => (
                <div
                  key={w}
                  className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. 五格盈亏比计算卡（BPS / 信用价差时自动高亮） */}
      {activeSpec.needsSpreadCalc && (
        <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
            <Calculator className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            3. 价差盈亏比五格计算卡（下单前填满五格）
          </h2>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <label className="text-xs text-gray-600 dark:text-gray-300">
              卖腿行权价 ($)
              <input
                type="number"
                step="0.5"
                value={shortStrike}
                onChange={(e) => setShortStrike(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              />
            </label>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              卖腿收权利金 ($)
              <input
                type="number"
                step="0.05"
                value={shortPremium}
                onChange={(e) => setShortPremium(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              />
            </label>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              买腿行权价 ($)
              <input
                type="number"
                step="0.5"
                value={longStrike}
                onChange={(e) => setLongStrike(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              />
            </label>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              买腿付权利金 ($)
              <input
                type="number"
                step="0.05"
                value={longPremium}
                onChange={(e) => setLongPremium(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              />
            </label>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              张数 (×100股)
              <input
                type="number"
                min="1"
                step="1"
                value={contracts}
                onChange={(e) => setContracts(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              />
            </label>
          </div>

          {spread.valid ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3.5 dark:bg-gray-900/60 sm:grid-cols-5">
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">① 净 Credit / 最大盈利</div>
                  <div className="mt-0.5 text-sm font-bold text-rose-600 tabular-nums dark:text-rose-400">
                    ${spread.netCredit.toFixed(2)} (${spread.maxProfitTotal.toFixed(0)})
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">② 最大亏损（封顶）</div>
                  <div className="mt-0.5 text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                    ${spread.maxLossTotal.toFixed(0)} ({spread.creditRatioPct.toFixed(1)}%价宽)
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">③ 盈亏平衡 / 预警线</div>
                  <div className="mt-0.5 text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                    ${spread.breakeven.toFixed(2)} / ${spread.alertPrice.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">④ 现价安全垫</div>
                  <div className="mt-0.5 text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                    {spread.cushionPct !== null ? `${spread.cushionPct.toFixed(1)}%` : "待读现价"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">⑤ ROC / 保本胜率</div>
                  <div className="mt-0.5 text-sm font-bold text-blue-600 tabular-nums dark:text-blue-400">
                    {spread.rocPct.toFixed(1)}% / {spread.breakevenWinRatePct.toFixed(1)}%
                  </div>
                </div>
              </div>
              <div
                className={`mt-3 rounded-md px-3 py-2 text-xs font-medium ${
                  spread.zone === "sweet"
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : spread.zone === "danger_high"
                    ? "bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                    : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                }`}
              >
                区间判定：{spread.zoneLabel}
              </div>
            </>
          ) : (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{spread.zoneLabel}</p>
          )}
        </section>
      )}

      {/* 4. 联动左侧 /rules 规则检查 + 精简开仓立案 */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
          <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          {activeSpec.needsSpreadCalc ? "4." : "3."} 联动交易规则检查 & 精简开仓立案
        </h2>

        {/* 联动 /rules 启用规则 */}
        <div className="mt-3">
          <div className="mb-2 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
            <span>
              已自动同步左侧「交易规则与观察」启用规则（{enabledRules.length} 条），勾选本次已核对项：
            </span>
            <a href="/rules" className="text-blue-600 hover:underline dark:text-blue-400">
              去管理规则 →
            </a>
          </div>
          {enabledRules.length > 0 ? (
            <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900/50 sm:grid-cols-2">
              {enabledRules.map((r) => (
                <label
                  key={r.id}
                  className="!mb-0 !flex-row flex cursor-pointer items-start gap-2 rounded-md p-1.5 text-xs text-gray-800 hover:bg-white dark:text-gray-200 dark:hover:bg-gray-800"
                >
                  <input
                    type="checkbox"
                    checked={checkedRuleIds.includes(r.id)}
                    onChange={() => toggleRule(r.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600"
                  />
                  <span className="leading-snug">{r.title}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">暂未读取到启用规则。</p>
          )}
        </div>

        {/* 精简开仓表单 */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-xs text-gray-600 dark:text-gray-300">
            账户脱敏键
            <input
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
          </label>
          <label className="text-xs text-gray-600 dark:text-gray-300">
            预计持有期 / 到期 DTE
            <input
              value={holdingPeriod}
              onChange={(e) => setHoldingPeriod(e.target.value)}
              placeholder="如 45 DTE / 2027-01-16"
              className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
          </label>
          <label className="text-xs text-gray-600 dark:text-gray-300">
            单笔最大可接受亏损 (USD)
            <input
              value={
                activeSpec.needsSpreadCalc && spread.valid
                  ? String(Math.round(spread.maxLossTotal))
                  : maxLoss
              }
              onChange={(e) => setMaxLoss(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
          </label>
        </div>

        <div className="mt-3">
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            本次开仓理由（必填，卖出复盘时原样同屏对照）
            <textarea
              rows={3}
              value={thesis}
              onChange={(e) => setThesis(e.target.value)}
              placeholder="例如：NVDA 进击球区恐慌 81 分，大跌观察期已过且 VIX 回落，选择 45 DTE 牛差 BPS 收租..."
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
          </label>
        </div>

        <div className="mt-3">
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            退出纪律预案（留空将自动采用策略默认预设：{activeSpec.defaultTakeProfit}）
            <input
              value={customExit}
              onChange={(e) => setCustomExit(e.target.value)}
              placeholder={activeSpec.defaultExitPlan}
              className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
          </label>
        </div>

        {submitError && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {submitError}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            已勾选 {checkedRuleIds.length}/{enabledRules.length} 条交易规则 · 将自动定格当前 FearDesk 信号快照
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerateAiChallenge()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
            >
              <Sparkles className="h-4 w-4" />
              AI 开仓挑刺包
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? "正在保存档案..." : `保存「${activeSpec.name.split("（")[0]}」开仓档案`}
            </button>
          </div>
        </div>

        {aiPrompt && (
          <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs dark:border-indigo-800/80 dark:bg-indigo-950/30">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {copiedAi
                  ? "已复制开仓前反方挑刺包！打开 Gemini 网页端或 Antigravity 按 Cmd+V 即可体检风险"
                  : "已生成开仓前反方挑刺包（请点击右侧复制）"}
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
            <div className="mt-3">
              <label className="block text-xs font-medium text-indigo-900 dark:text-indigo-200">
                粘贴 AI 挑刺结论（可选，点击上方「保存开仓档案」时自动随本笔档案一起定格留证）
                <textarea
                  rows={3}
                  value={aiFeedback}
                  onChange={(e) => setAiFeedback(e.target.value)}
                  placeholder="把 Gemini / Antigravity 提醒的风险点粘在这里，未来平仓复盘时同屏对照..."
                  className="mt-1 w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-xs text-gray-900 placeholder:text-gray-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                />
              </label>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
