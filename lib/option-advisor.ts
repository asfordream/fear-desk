export type HoldingState = "has_stock" | "no_stock";
export type StockIntent = "protect" | "enhance";
export type DirectionView = "bullish_left" | "bullish_right" | "bullish_want_shares" | "bearish" | "unclear";

export type StrategyKey =
  | "bps"
  | "csp"
  | "covered_call"
  | "wheel"
  | "call_spread_leaps"
  | "bear_put_hedge"
  | "stock_dca"
  | "no_trade";

export interface StrategySpec {
  key: StrategyKey;
  code: string;
  name: string;
  badge: string;
  direction: "LONG" | "SHORT" | "NEUTRAL";
  assetType: "OPTION" | "STOCK";
  summary: string;
  paramsHint: string;
  forbidHint: string;
  defaultTakeProfit: string;
  defaultStopLoss: string;
  defaultExitPlan: string;
  needsSpreadCalc?: boolean;
}

export const STRATEGY_CATALOG: Record<StrategyKey, StrategySpec> = {
  bps: {
    key: "bps",
    code: "bull_put_spread",
    name: "Bull Put Spread（牛差 BPS · 主力）",
    badge: "右侧主力 · 尾部封顶",
    direction: "LONG",
    assetType: "OPTION",
    summary: "收 Credit 的看多价差结构，用买腿锁死尾部风险，适合右侧企稳窗口胜率驱动。",
    paramsHint: "DTE ≥ 45天 · 赔率 1–2:1 · Credit 占价宽 50%–65% 甜蜜带（≥75% 禁区）· 短腿 ≤ 现价+30% · 单笔最大亏 ≤ 账户 1%–2%",
    forbidHint: "禁区：单边下跌未企稳、到期前有财报、Credit 占价宽 ≥75% 赌命单。",
    defaultTakeProfit: "三档 GTC 挂单：盈利 30% 平一半 / 50% 清大部分 / 75% 全清",
    defaultStopLoss: "临近预警线（标的跌至卖腿行权价×105%）提前减仓，触及预设止损线机械平仓",
    defaultExitPlan: "开仓即挂三档 GTC 止盈单；不因回本执念扛单；Roll 仅用于核心逻辑未变的主动调仓",
    needsSpreadCalc: true,
  },
  csp: {
    key: "csp",
    code: "cash_secured_put",
    name: "Sell Put（CSP · 现金担保接货）",
    badge: "门④ 接货 · 全额担保",
    direction: "LONG",
    assetType: "OPTION",
    summary: "愿意在更低价格接货并用足额现金担保，赚取 Theta + IV 溢价。",
    paramsHint: "DTE 30–45天 · 行权价设在支撑位/真心觉得便宜的价格 · 全额现金担保（严禁裸卖）",
    forbidHint: "禁区：下跌趋势、恐慌底、单日±10%高波动标的、接不住的仓位规模。",
    defaultTakeProfit: "权利金回落 50%–70% 分批止盈，或接受到期按目标价接货",
    defaultStopLoss: "跌破核心支撑或基本面证伪时止损/主动 Roll，绝不超出接货能力",
    defaultExitPlan: "开仓写清三行预案：止损线 / Roll 条件 / 接货后持仓计划",
  },
  wheel: {
    key: "wheel",
    code: "wheel_cycle",
    name: "Wheel 轮子（CSP → 接货 → Covered Call 循环）",
    badge: "循环收租 · 长期看好",
    direction: "LONG",
    assetType: "OPTION",
    summary: "现金担保卖 Put 接货后，转入持股卖 Covered Call 循环赚取 Theta；前提是这份 Delta 敞口你本来就想长期持有。",
    paramsHint: "阶段① CSP（30–45 DTE，便宜支撑位）→ 若被行权接货 → 阶段② Covered Call（高 IV + 被行权也开心的位置）",
    forbidHint: "禁区：只贪权利金但根本不想接货的标的、业绩暴雷/基本面走坏票。",
    defaultTakeProfit: "单轮权利金盈利 50%–75% 提前落袋或按计划进入下一轮切换",
    defaultStopLoss: "若标的底层逻辑证伪，直接终止轮子并清仓止损，不硬扛死循环",
    defaultExitPlan: "每轮明确当前处于阶段①（卖 Put）还是阶段②（持股卖 Call），Roll 仅限逻辑未变",
  },
  covered_call: {
    key: "covered_call",
    code: "covered_call",
    name: "Covered Call（持股增强 · 一次性止盈）",
    badge: "门② 增强 · 三条件齐备",
    direction: "NEUTRAL",
    assetType: "OPTION",
    summary: "已有正股底仓，在 IV 偏高且短期不指望大涨时，把行权价设在「被行权也开心」的位置收取权利金。",
    paramsHint: "三条件同时成立：IV 百分位偏高 + 不看大涨 + 接受行权止盈 · DTE 1–3 个月 · 较深虚值",
    forbidHint: "禁区：抄底场景、真心还看大涨的票、重大利好催化/财报临近（利好来了先拆 Call）。",
    defaultTakeProfit: "权利金盈利 50%–75% 平仓落袋，或到期按目标价被行权止盈",
    defaultStopLoss: "若突发超预期利好且转为强看涨，先买回拆掉 Call 保留正股上行",
    defaultExitPlan: "本质是带权利金的一次性止盈工具，不和正股主升浪对着干",
  },
  call_spread_leaps: {
    key: "call_spread_leaps",
    code: "bull_call_spread_or_leaps",
    name: "Bull Call Spread / 小仓 LEAPS（左侧看多）",
    badge: "门③ 左侧 · 风险封顶",
    direction: "LONG",
    assetType: "OPTION",
    summary: "左侧恐慌接刀无确认信号时，用付 Debit 的 Call 价差或小仓深实值 LEAPS 表达看多，天然锁定最大亏损。",
    paramsHint: "Call 价差（付 Debit）替代长期杠杆 ETF；LEAPS 选 6 个月以上、Delta 0.70–0.85 降低时间衰减",
    forbidHint: "禁区：左侧未企稳时裸卖 Put 接飞刀、重仓短期虚值末日 Call 赌方向。",
    defaultTakeProfit: "波段拉升至目标位或盈利 30%–50% 分批减仓锁盈",
    defaultStopLoss: "亏损达到单笔预算上限或关键低点跌破后严格退出",
    defaultExitPlan: "期权吃波段、正股拿趋势；左侧坚持分批与风险封顶",
  },
  bear_put_hedge: {
    key: "bear_put_hedge",
    code: "bear_put_spread",
    name: "Bear Put Spread / 保护性 Put（保护与看空）",
    badge: "门① 保护 / 看空首选",
    direction: "SHORT",
    assetType: "OPTION",
    summary: "有正股优先分层减仓，若需保留底仓则用保护性 Put / Bear Put Spread 控制下行；纯看空首选 Bear Put Spread。",
    paramsHint: "对冲预算红线 ≤ 仓位 5% · 优先级：分层减仓 > Long Put > Bear Put Spread > Collar（拆 Collar 先买回 Call）",
    forbidHint: "禁区：无底仓却自称对冲（那其实是反向方向仓）、整月盲目买保险白耗保费。",
    defaultTakeProfit: "下跌目标到位或恐慌释放后及时落袋，不贪恋尾部",
    defaultStopLoss: "对冲保费视为已支付成本；若为方向做空，突破止损位机械平仓",
    defaultExitPlan: "对冲是为了保住本金和下次机会，不是为了靠对冲赚钱",
  },
  stock_dca: {
    key: "stock_dca",
    code: "long_stock_dca",
    name: "正股分批 DCA（左侧底仓）",
    badge: "无时间衰减 · 分批建仓",
    direction: "LONG",
    assetType: "STOCK",
    summary: "恐慌左侧无 Theta 衰减压力，适合优质标的错杀时分批建立长期底仓。",
    paramsHint: "分 3–4 批定距/定条件建仓，单标的仓位不超上限",
    forbidHint: "禁区：把 3x 杠杆 ETF 当正股长期持有（波动率税严重侵蚀复利）。",
    defaultTakeProfit: "趋势确立后正股拿主升，偏离过高时分批止盈或配 Covered Call",
    defaultStopLoss: "基本面逻辑破坏时果断止损，不因回本执念死扛",
    defaultExitPlan: "严格按批次预算执行，不一次打满子弹",
  },
  no_trade: {
    key: "no_trade",
    code: "no_trade",
    name: "不交易（纪律跳过）",
    badge: "散户最大优势",
    direction: "NEUTRAL",
    assetType: "STOCK",
    summary: "大多数机会是平庸的，先筛掉。方向不明、三闸门未过或赔率不划算时，「不交易」本身就是最高质量的决策。",
    paramsHint: "记录跳过原因，同样沉淀进复盘档案",
    forbidHint: "警惕 FOMO 追高与为了交易而交易。",
    defaultTakeProfit: "不适用（纪律观望）",
    defaultStopLoss: "最大亏损 0（保住本金）",
    defaultExitPlan: "等待清晰信号与三闸门全部通过后再出手",
  },
};

export interface DecisionInput {
  holding: HoldingState;
  stockIntent: StockIntent;
  direction: DirectionView;
  gates: {
    liquidityOk: boolean;
    ivReadable: boolean;
    noEarningsBeforeExpiry: boolean;
    riskAcceptable: boolean;
  };
  cspCheck?: {
    understand: boolean;
    cashSecured: boolean;
    trulyCheap: boolean;
  };
  ccCheck?: {
    ivHigh: boolean;
    noBigRally: boolean;
    acceptAssignment: boolean;
  };
}

export interface DecisionOutput {
  primary: StrategySpec;
  alternatives: StrategySpec[];
  branchLabel: string;
  warnings: string[];
  gatesPassed: boolean;
}

export function evaluateOptionTree(input: DecisionInput): DecisionOutput {
  const warnings: string[] = [];
  const { gates } = input;
  const gatesPassed =
    gates.liquidityOk &&
    gates.ivReadable &&
    gates.noEarningsBeforeExpiry &&
    gates.riskAcceptable;

  if (!gates.noEarningsBeforeExpiry) {
    warnings.push("财报闸门未过：到期日前存在财报事件，严禁盲目卖方收租（警惕 IV Crush 或跳空穿腿）。");
  }
  if (!gates.liquidityOk) {
    warnings.push("流动性闸门未过：OI 不足或买卖点差过宽，滑点会吞噬期望收益。");
  }
  if (!gates.ivReadable) {
    warnings.push("IV 闸门未过：请先确认 IV 百分位与隐含波动幅度，不要把 Implied Move 当成 IV。");
  }
  if (!gates.riskAcceptable) {
    warnings.push("风控底线未确认：必须确保单笔最大亏损可承受、行权资金充足且结构能用一句话解释。");
  }

  if (input.holding === "has_stock") {
    if (input.stockIntent === "protect") {
      return {
        primary: STRATEGY_CATALOG.bear_put_hedge,
        alternatives: [STRATEGY_CATALOG.no_trade],
        branchLabel: "Q1 有正股 → 门① 保护（先评估分层减仓，再考虑期权对冲）",
        warnings,
        gatesPassed,
      };
    }
    const cc = input.ccCheck;
    if (cc && (!cc.ivHigh || !cc.noBigRally || !cc.acceptAssignment)) {
      warnings.push("Covered Call 需同时满足「IV 偏高 + 不看大涨 + 接受行权止盈」三条，缺一建议暂缓。");
    }
    return {
      primary: STRATEGY_CATALOG.covered_call,
      alternatives: [STRATEGY_CATALOG.wheel, STRATEGY_CATALOG.no_trade],
      branchLabel: "Q1 有正股 → 门② 增强（Covered Call 一次性止盈 / Wheel 阶段②）",
      warnings,
      gatesPassed,
    };
  }

  if (input.direction === "unclear") {
    return {
      primary: STRATEGY_CATALOG.no_trade,
      alternatives: [],
      branchLabel: "Q1 无正股 → Q2 方向不明确 → 输出：不交易",
      warnings,
      gatesPassed,
    };
  }

  if (input.direction === "bullish_left") {
    warnings.push("左侧恐慌未企稳：只配分批 DCA、Call 价差（付 Debit）或小仓 LEAPS，严禁裸卖 Put 收租。");
    return {
      primary: STRATEGY_CATALOG.call_spread_leaps,
      alternatives: [STRATEGY_CATALOG.stock_dca, STRATEGY_CATALOG.no_trade],
      branchLabel: "Q1 无正股 → 门③ 看多（左侧恐慌接刀 · 分批有保护）",
      warnings,
      gatesPassed,
    };
  }

  if (input.direction === "bullish_right") {
    return {
      primary: STRATEGY_CATALOG.bps,
      alternatives: [STRATEGY_CATALOG.wheel, STRATEGY_CATALOG.call_spread_leaps],
      branchLabel: "Q1 无正股 → 门③ 看多（右侧窗口打开 · BPS 牛差现金流主力）",
      warnings,
      gatesPassed,
    };
  }

  if (input.direction === "bullish_want_shares") {
    const csp = input.cspCheck;
    if (csp && (!csp.understand || !csp.cashSecured || !csp.trulyCheap)) {
      warnings.push("Sell Put / Wheel 三底线未全勾（看得懂 + 全额现金担保 + 真心觉得便宜），严禁裸卖。");
    }
    return {
      primary: STRATEGY_CATALOG.wheel,
      alternatives: [STRATEGY_CATALOG.csp, STRATEGY_CATALOG.bps],
      branchLabel: "Q1 无正股 → 门④ 接货（看好愿接货 · Wheel 轮子 / CSP 现金担保）",
      warnings,
      gatesPassed,
    };
  }

  return {
    primary: STRATEGY_CATALOG.bear_put_hedge,
    alternatives: [STRATEGY_CATALOG.no_trade],
    branchLabel: "Q1 无正股 → 看空（首选 Bear Put Spread 付 Debit 锁风险）",
    warnings,
    gatesPassed,
  };
}

export interface SpreadCalcInput {
  spot: number;
  shortStrike: number;
  shortPremium: number;
  longStrike: number;
  longPremium: number;
  contracts: number;
}

export interface SpreadCalcResult {
  valid: boolean;
  width: number;
  netCredit: number;
  maxProfitTotal: number;
  maxLossPerShare: number;
  maxLossTotal: number;
  breakeven: number;
  cushionPct: number | null;
  creditRatioPct: number;
  rocPct: number;
  breakevenWinRatePct: number;
  alertPrice: number;
  zone: "sweet" | "danger_high" | "low_yield" | "invalid";
  zoneLabel: string;
}

export function calcSpreadMetrics(input: SpreadCalcInput): SpreadCalcResult {
  const { spot, shortStrike, shortPremium, longStrike, longPremium, contracts } = input;
  const qty = Math.max(1, Math.floor(contracts || 1));
  const width = shortStrike - longStrike;
  const netCredit = shortPremium - longPremium;
  if (!(width > 0) || !(netCredit > 0) || netCredit >= width) {
    return {
      valid: false,
      width: Math.max(0, width),
      netCredit: Math.max(0, netCredit),
      maxProfitTotal: 0,
      maxLossPerShare: 0,
      maxLossTotal: 0,
      breakeven: 0,
      cushionPct: null,
      creditRatioPct: 0,
      rocPct: 0,
      breakevenWinRatePct: 0,
      alertPrice: 0,
      zone: "invalid",
      zoneLabel: "请确认卖腿行权价 > 买腿行权价，且净收权利金 > 0 且小于价宽",
    };
  }

  const maxLossPerShare = width - netCredit;
  const maxProfitTotal = netCredit * 100 * qty;
  const maxLossTotal = maxLossPerShare * 100 * qty;
  const breakeven = shortStrike - netCredit;
  const cushionPct = spot > 0 ? ((spot - breakeven) / spot) * 100 : null;
  const creditRatioPct = (netCredit / width) * 100;
  const rocPct = (netCredit / maxLossPerShare) * 100;
  const breakevenWinRatePct = (maxLossPerShare / width) * 100;
  const alertPrice = shortStrike * 1.05;

  let zone: SpreadCalcResult["zone"] = "sweet";
  let zoneLabel = "甜蜜带（Credit 占价宽 50%–65%，符合课程主力区间）";
  if (creditRatioPct >= 75) {
    zone = "danger_high";
    zoneLabel = "禁区警告（Credit 占价宽 ≥75%，赔率过高易被击穿）";
  } else if (creditRatioPct < 50) {
    zone = "low_yield";
    zoneLabel = "偏保守区（Credit 占价宽 <50%，安全垫更厚但单笔 ROC 偏低）";
  } else if (creditRatioPct > 65) {
    zone = "low_yield";
    zoneLabel = "偏激进区（65%–75%，请严格控制仓位并紧盯预警线）";
  }

  return {
    valid: true,
    width,
    netCredit,
    maxProfitTotal,
    maxLossPerShare,
    maxLossTotal,
    breakeven,
    cushionPct,
    creditRatioPct,
    rocPct,
    breakevenWinRatePct,
    alertPrice,
    zone,
    zoneLabel,
  };
}
