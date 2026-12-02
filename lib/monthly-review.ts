import { STRATEGY_CATALOG } from "@/lib/option-advisor";

export interface MonthlyCaseInput {
  id: string;
  draft: { strategy?: string; identity?: { asset_type?: string; symbol?: string } } | null;
  signal: unknown | null;
  plans: Array<{ plan: { strategy?: string; identity?: { asset_type?: string; symbol?: string } }; after_trade?: boolean }>;
  allocations: Array<{ id: string }>;
  after_trade?: boolean;
  review: Array<{ confirmed: boolean }>;
}

export interface MonthlyFillInput {
  id: string;
  symbol: string;
  asset_type: string;
  currency: string;
}

export interface MonthlyAttributionInput {
  match_id: string;
  portions: Array<{
    case_id: string;
    currency: string;
    gross: string;
    net: string | null;
  }>;
}

export interface StrategyStatRow {
  strategyCode: string;
  label: string;
  cases: number;
  linkedCases: number;
  reviewedCases: number;
  wins: number;
  losses: number;
  grossTotal: number;
  netTotal: number | null;
  currency: string;
}

export interface MonthlyDiagnosis {
  totalCases: number;
  signalBackedCases: number;
  reviewedCases: number;
  optionFillCount: number;
  stockFillCount: number;
  optionCaseCount: number;
  stockCaseCount: number;
  strategyRows: StrategyStatRow[];
}

const OPTION_SYMBOL_RE = /[A-Z]{1,6}\d{6}[CP]\d+/;

function isOptionSymbolOrType(assetType?: string, symbol?: string): boolean {
  if ((assetType || "").toUpperCase() === "OPTION") return true;
  return OPTION_SYMBOL_RE.test((symbol || "").toUpperCase());
}

function strategyDisplayLabel(code: string): string {
  const matched = Object.values(STRATEGY_CATALOG).find((s) => s.code === code);
  if (matched) return matched.name.split("（")[0];
  const fallback: Record<string, string> = {
    long_stock: "正股多头",
    short_stock: "正股空头",
  };
  return fallback[code] || code || "未分类策略";
}

export function buildMonthlyDiagnosis(
  cases: MonthlyCaseInput[],
  fills: MonthlyFillInput[],
  attributions: MonthlyAttributionInput[]
): MonthlyDiagnosis {
  let optionFillCount = 0;
  let stockFillCount = 0;
  for (const f of fills) {
    if (isOptionSymbolOrType(f.asset_type, f.symbol)) optionFillCount++;
    else stockFillCount++;
  }

  const pnlByCase = new Map<string, { gross: number; net: number; hasNullNet: boolean; currency: string; matched: boolean }>();
  for (const attr of attributions) {
    for (const p of attr.portions) {
      const cur = pnlByCase.get(p.case_id) ?? {
        gross: 0,
        net: 0,
        hasNullNet: false,
        currency: p.currency || "USD",
        matched: false,
      };
      cur.gross += Number(p.gross) || 0;
      if (p.net === null) cur.hasNullNet = true;
      else cur.net += Number(p.net) || 0;
      cur.matched = true;
      pnlByCase.set(p.case_id, cur);
    }
  }

  let signalBackedCases = 0;
  let reviewedCases = 0;
  let optionCaseCount = 0;
  let stockCaseCount = 0;
  const byStrategy = new Map<string, StrategyStatRow>();

  for (const c of cases) {
    const plan = c.draft ?? c.plans.at(-1)?.plan;
    const code = plan?.strategy || "uncategorized";
    const isOpt = isOptionSymbolOrType(plan?.identity?.asset_type, plan?.identity?.symbol);
    if (isOpt) optionCaseCount++;
    else stockCaseCount++;

    const isAfter = Boolean(c.after_trade || c.plans[0]?.after_trade);
    if (c.signal && !isAfter) signalBackedCases++;
    const hasReview = c.review.length > 0;
    if (hasReview) reviewedCases++;

    const row = byStrategy.get(code) ?? {
      strategyCode: code,
      label: strategyDisplayLabel(code),
      cases: 0,
      linkedCases: 0,
      reviewedCases: 0,
      wins: 0,
      losses: 0,
      grossTotal: 0,
      netTotal: 0,
      currency: "USD",
    };
    row.cases++;
    if (c.allocations.length > 0) row.linkedCases++;
    if (hasReview) row.reviewedCases++;

    const pnl = pnlByCase.get(c.id);
    if (pnl && pnl.matched) {
      row.currency = pnl.currency;
      row.grossTotal += pnl.gross;
      if (pnl.hasNullNet || row.netTotal === null) {
        row.netTotal = null;
      } else {
        row.netTotal += pnl.net;
      }
      const judge = pnl.hasNullNet ? pnl.gross : pnl.net;
      if (judge > 0) row.wins++;
      else if (judge < 0) row.losses++;
    }
    byStrategy.set(code, row);
  }

  const strategyRows = [...byStrategy.values()].sort((a, b) => b.cases - a.cases);
  return {
    totalCases: cases.length,
    signalBackedCases,
    reviewedCases,
    optionFillCount,
    stockFillCount,
    optionCaseCount,
    stockCaseCount,
    strategyRows,
  };
}
