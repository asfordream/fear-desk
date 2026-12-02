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
  qty?: string;
  price?: string;
  fee?: string | null;
  side?: string;
  open_close?: string;
  trade_date?: string;
}

export interface MonthlyMatchInput {
  id: string;
  symbol: string;
  currency: string;
  gross: string;
  net: string | null;
  fee: string | null;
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

export interface ContractDetailRow {
  symbol: string;
  displayLabel: string;
  isOption: boolean;
  right?: "C" | "P";
  buyCount: number;
  sellCount: number;
  totalFills: number;
  totalQty: number;
  avgPrice: number;
  turnover: number;
  totalFee: number;
  missingFeeCount: number;
  currency: string;
}

export interface SymbolMonthlyRow {
  underlying: string;
  currency: string;
  contractCount: number;
  optionFills: number;
  callFills: number;
  putFills: number;
  stockFills: number;
  totalFills: number;
  turnover: number;
  totalFee: number;
  missingFeeCount: number;
  grossPnl: number | null;
  netPnl: number | null;
  matchedCount: number;
  contracts: ContractDetailRow[];
}

export interface MonthlyDiagnosis {
  totalCases: number;
  signalBackedCases: number;
  reviewedCases: number;
  optionFillCount: number;
  callFillCount: number;
  putFillCount: number;
  stockFillCount: number;
  optionCaseCount: number;
  stockCaseCount: number;
  totalFeeByCurrency: Record<string, { amount: number; missing: number }>;
  totalTurnoverByCurrency: Record<string, number>;
  strategyRows: StrategyStatRow[];
  symbolRows: SymbolMonthlyRow[];
}

const OPTION_DETAIL_RE = /^(?:[A-Z]{2}\.)?([A-Z]{1,6})(\d{2})(\d{2})(\d{2})([CP])(\d+)$/;
const OPTION_SYMBOL_RE = /[A-Z]{1,6}\d{6}[CP]\d+/;

export interface ParsedContract {
  underlying: string;
  isOption: boolean;
  right?: "C" | "P";
  expiry?: string;
  strike?: string;
  displayLabel: string;
}

export function parseContractSymbol(symbol: string, assetType?: string): ParsedContract {
  const clean = (symbol || "").trim().toUpperCase();
  const m = clean.match(OPTION_DETAIL_RE);
  if (m) {
    const [, underlying, , mm, dd, right, strikeRaw] = m;
    const strikeNum = Number(strikeRaw) / 1000;
    const strike = Number.isFinite(strikeNum)
      ? strikeNum % 1 === 0
        ? String(strikeNum)
        : strikeNum.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
      : strikeRaw;
    return {
      underlying,
      isOption: true,
      right: right as "C" | "P",
      expiry: `${mm}-${dd}`,
      strike,
      displayLabel: `${mm}-${dd} $${strike} ${right === "C" ? "Call" : "Put"}`,
    };
  }
  const stripped = clean.replace(/^[A-Z]{2}\./, "") || clean || "UNKNOWN";
  const isOpt = (assetType || "").toUpperCase() === "OPTION" || OPTION_SYMBOL_RE.test(clean);
  return {
    underlying: stripped,
    isOption: isOpt,
    displayLabel: isOpt ? stripped : "正股",
  };
}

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

function isBuySide(side?: string): boolean {
  const s = (side || "").toUpperCase();
  return s === "BUY" || s === "BUY_BACK" || s.startsWith("B");
}

export function buildMonthlyDiagnosis(
  cases: MonthlyCaseInput[],
  fills: MonthlyFillInput[],
  attributions: MonthlyAttributionInput[],
  matches: MonthlyMatchInput[] = []
): MonthlyDiagnosis {
  let optionFillCount = 0;
  let callFillCount = 0;
  let putFillCount = 0;
  let stockFillCount = 0;

  const totalFeeByCurrency: Record<string, { amount: number; missing: number }> = {};
  const totalTurnoverByCurrency: Record<string, number> = {};

  interface MutableContract extends ContractDetailRow {
    weightedPriceSum: number;
  }
  interface MutableSymbol {
    underlying: string;
    currency: string;
    optionFills: number;
    callFills: number;
    putFills: number;
    stockFills: number;
    totalFills: number;
    turnover: number;
    totalFee: number;
    missingFeeCount: number;
    grossPnl: number | null;
    netPnl: number | null;
    hasNullNet: boolean;
    matchedCount: number;
    contracts: Map<string, MutableContract>;
  }

  const byUnderlying = new Map<string, MutableSymbol>();

  for (const f of fills) {
    const parsed = parseContractSymbol(f.symbol, f.asset_type);
    const cur = (f.currency || "USD").toUpperCase();
    const qty = Math.abs(Number(f.qty) || 0);
    const price = Math.abs(Number(f.price) || 0);
    // Standard US equity option multiplier is 100 shares per contract.
    const multiplier = parsed.isOption ? 100 : 1;
    const turnover = qty * price * multiplier;
    const feeVal = f.fee == null || f.fee === "" ? null : Math.abs(Number(f.fee));
    const hasFee = feeVal !== null && Number.isFinite(feeVal);

    if (parsed.isOption) {
      optionFillCount++;
      if (parsed.right === "C") callFillCount++;
      else if (parsed.right === "P") putFillCount++;
    } else {
      stockFillCount++;
    }

    if (!totalFeeByCurrency[cur]) totalFeeByCurrency[cur] = { amount: 0, missing: 0 };
    if (hasFee) totalFeeByCurrency[cur].amount += feeVal;
    else totalFeeByCurrency[cur].missing += 1;

    totalTurnoverByCurrency[cur] = (totalTurnoverByCurrency[cur] || 0) + turnover;

    const uKey = `${parsed.underlying}::${cur}`;
    const uRow: MutableSymbol = byUnderlying.get(uKey) ?? {
      underlying: parsed.underlying,
      currency: cur,
      optionFills: 0,
      callFills: 0,
      putFills: 0,
      stockFills: 0,
      totalFills: 0,
      turnover: 0,
      totalFee: 0,
      missingFeeCount: 0,
      grossPnl: null,
      netPnl: null,
      hasNullNet: false,
      matchedCount: 0,
      contracts: new Map(),
    };

    uRow.totalFills++;
    if (parsed.isOption) {
      uRow.optionFills++;
      if (parsed.right === "C") uRow.callFills++;
      else if (parsed.right === "P") uRow.putFills++;
    } else {
      uRow.stockFills++;
    }
    uRow.turnover += turnover;
    if (hasFee) uRow.totalFee += feeVal;
    else uRow.missingFeeCount++;

    const cKey = f.symbol || parsed.displayLabel;
    const cRow: MutableContract = uRow.contracts.get(cKey) ?? {
      symbol: f.symbol,
      displayLabel: parsed.displayLabel,
      isOption: parsed.isOption,
      right: parsed.right,
      buyCount: 0,
      sellCount: 0,
      totalFills: 0,
      totalQty: 0,
      avgPrice: 0,
      weightedPriceSum: 0,
      turnover: 0,
      totalFee: 0,
      missingFeeCount: 0,
      currency: cur,
    };
    cRow.totalFills++;
    if (isBuySide(f.side)) cRow.buyCount++;
    else cRow.sellCount++;
    cRow.totalQty += qty;
    cRow.weightedPriceSum += qty * price;
    cRow.avgPrice = cRow.totalQty > 0 ? cRow.weightedPriceSum / cRow.totalQty : price;
    cRow.turnover += turnover;
    if (hasFee) cRow.totalFee += feeVal;
    else cRow.missingFeeCount++;
    uRow.contracts.set(cKey, cRow);

    byUnderlying.set(uKey, uRow);
  }

  // Merge FIFO realized matches by underlying + currency
  for (const m of matches) {
    const parsed = parseContractSymbol(m.symbol);
    const cur = (m.currency || "USD").toUpperCase();
    const uKey = `${parsed.underlying}::${cur}`;
    const uRow = byUnderlying.get(uKey);
    if (!uRow) continue;
    const g = Number(m.gross);
    if (Number.isFinite(g)) {
      uRow.grossPnl = (uRow.grossPnl ?? 0) + g;
    }
    if (m.net === null || m.net === "") {
      uRow.hasNullNet = true;
      uRow.netPnl = null;
    } else if (!uRow.hasNullNet) {
      const n = Number(m.net);
      if (Number.isFinite(n)) uRow.netPnl = (uRow.netPnl ?? 0) + n;
    }
    uRow.matchedCount++;
  }

  const symbolRows: SymbolMonthlyRow[] = [...byUnderlying.values()]
    .map((u) => {
      const contracts = [...u.contracts.values()]
        .map(({ weightedPriceSum: _ignored, ...rest }) => {
          void _ignored;
          return rest;
        })
        .sort((a, b) => b.totalFills - a.totalFills || b.turnover - a.turnover);
      const optionContractCount = contracts.filter((c) => c.isOption).length;
      return {
        underlying: u.underlying,
        currency: u.currency,
        contractCount: optionContractCount,
        optionFills: u.optionFills,
        callFills: u.callFills,
        putFills: u.putFills,
        stockFills: u.stockFills,
        totalFills: u.totalFills,
        turnover: u.turnover,
        totalFee: u.totalFee,
        missingFeeCount: u.missingFeeCount,
        grossPnl: u.grossPnl,
        netPnl: u.hasNullNet ? null : u.netPnl,
        matchedCount: u.matchedCount,
        contracts,
      };
    })
    .sort((a, b) => b.totalFills - a.totalFills || b.turnover - a.turnover);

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
    callFillCount,
    putFillCount,
    stockFillCount,
    optionCaseCount,
    stockCaseCount,
    totalFeeByCurrency,
    totalTurnoverByCurrency,
    strategyRows,
    symbolRows,
  };
}
