"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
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
