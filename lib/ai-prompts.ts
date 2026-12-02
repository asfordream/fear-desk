import type { MonthlyDiagnosis } from "@/lib/monthly-review";

export interface MonthlyPromptSummary {
  account: string;
  currency: string;
  gross: string;
  net: string | null;
  fee: string | null;
}

export function buildMonthlyAiPrompt({
  month,
  diagnosis,
  reportSummaries,
  notes,
}: {
  month: string;
  diagnosis: MonthlyDiagnosis;
  reportSummaries: MonthlyPromptSummary[];
  notes: Record<string, string>;
}): string {
  const totalFills = diagnosis.optionFillCount + diagnosis.stockFillCount;
  const turnoverLines = Object.entries(diagnosis.totalTurnoverByCurrency)
    .map(([cur, amt]) => `${amt.toFixed(2)} ${cur}`)
    .join("；");
  const feeLines = Object.entries(diagnosis.totalFeeByCurrency)
    .map(
      ([cur, item]) =>
        `${item.amount.toFixed(2)} ${cur}${item.missing > 0 ? `（另有 ${item.missing} 笔待核费用）` : "（已完整覆盖）"}`
    )
    .join("；");

  const pnlSection =
    reportSummaries.length > 0
      ? reportSummaries
          .map(
            (s) =>
              `- ${s.account} (${s.currency})：已实现毛盈亏 ${s.gross}，费用 ${s.fee ?? "未知"}，已实现净盈亏 ${s.net ?? "未知"}`
          )
          .join("\n")
      : "- 尚未生成本月 FIFO 已实现盈亏草稿（请仅就成交结构、活跃度、手续费与合约集中度做诊断，不得编造盈亏数字）。";

  const topSymbols = diagnosis.symbolRows
    .slice(0, 15)
    .map((r, i) => {
      const note = (notes[`${r.underlying}::${r.currency}`] || "").trim();
      const pnlText =
        r.netPnl !== null
          ? `净盈亏 ${r.netPnl >= 0 ? "+" : ""}${r.netPnl.toFixed(2)} ${r.currency}`
          : r.grossPnl !== null
            ? `毛盈亏 ${r.grossPnl >= 0 ? "+" : ""}${r.grossPnl.toFixed(2)} ${r.currency}（缺费用）`
            : "盈亏待核算";
      const contractSummary = r.contracts
        .slice(0, 4)
        .map((c) => `${c.displayLabel}[买${c.buyCount}/卖${c.sellCount}, 均价${c.avgPrice.toFixed(2)}]`)
        .join("；");
      return `${i + 1}. **${r.underlying}**（${r.currency}）：共 ${r.totalFills} 笔（期权 ${r.optionFills}[Call ${r.callFills} / Put ${r.putFills}]，正股 ${r.stockFills}）｜成交总额 ${r.turnover.toFixed(2)}｜手续费 ${r.totalFee.toFixed(2)}｜${pnlText}${note ? `｜本人点评：「${note}」` : ""}\n   - 主要合约：${contractSummary}`;
    })
    .join("\n");

  const strategySection =
    diagnosis.strategyRows.length > 0
      ? diagnosis.strategyRows
          .map(
            (s) =>
              `- ${s.label}：立案 ${s.cases} / 已关联 ${s.linkedCases} / 已复盘 ${s.reviewedCases}｜胜 ${s.wins} 负 ${s.losses}｜净盈亏 ${s.netTotal === null ? "待核算" : `${s.netTotal.toFixed(2)} ${s.currency}`}`
          )
          .join("\n")
      : "- 本月暂无通过「开仓决策」事前立案的策略记录。";

  return `你现在是我的**量化与美股期权交易复盘教练**。请严格基于下方 FearDesk 导出的 **${month} 真实实盘统计数据**做深度行为诊断。

> 硬约束：严禁编造任何未给出的价格、盈亏或行情；缺失项明确标注为「未核算/待补充」；结论采用「数据 → 问题根因 → 下月可执行动作」结构，使用简体中文。

## 一、${month} 整体交易概览
- **总成交笔数**：${totalFills} 笔（期权 ${diagnosis.optionFillCount} 笔 [Call ${diagnosis.callFillCount} · Put ${diagnosis.putFillCount}]，正股 ${diagnosis.stockFillCount} 笔）
- **涉及底层标的**：${diagnosis.symbolRows.length} 只
- **本月成交总额（期权按100股/张估算权利金）**：${turnoverLines || "无"}
- **本月发生手续费**：${feeLines || "无"}
- **事前立案与复盘纪律**：立案 ${diagnosis.totalCases} 笔，带信号快照 ${diagnosis.signalBackedCases} 笔，已完成对照复盘 ${diagnosis.reviewedCases} 笔

## 二、已实现盈亏汇总（FIFO 确定性口径）
${pnlSection}

## 三、底层标的实盘汇总（按成交活跃度 Top 15）
${topSymbols || "- 本月无成交记录"}

## 四、事前策略立案表现
${strategySection}

---

## 请你从以下 4 个维度输出《${month} 交易行为诊断报告》：
1. **交易频率与手续费磨损评估**：手续费占成交总额比例是否偏高？是否存在高频来回倒腾、反复试错磨损摩擦成本的标的？
2. **方向与期权结构暴露**：Call vs Put 比例、单标的集中度、合约期限分布是否失衡？（结合《S1 期权进阶课》风控原则点评）
3. **盈亏归因与纪律盲点**：结合我的「本人点评」与事前立案率，指出最值得警惕的 2–3 个交易习惯问题。
4. **提炼 2–3 条可直接写入 FearDesk 交易规则库（/rules）的新纪律**：每条给出「规则标题（≤20字）」「触发条件」「验证方式」，方便我直接复制入库。`;
}

export interface AdvisorPromptInput {
  symbol: string;
  price?: number | null;
  fearScore?: number | null;
  form?: string;
  assessment?: string;
  earningsText?: string;
  gates: { liquidity: boolean; ivReadable: boolean; noEarnings: boolean; baseline: boolean };
  branchLabel: string;
  strategyName: string;
  direction: string;
  holdingPeriod: string;
  maxLoss: string;
  spreadSummary?: string;
  thesis: string;
  exitPlan: string;
  checkedRules: string[];
  uncheckedRules: string[];
}

export function buildAdvisorAiPrompt(input: AdvisorPromptInput): string {
  const gateText = [
    `流动性好=${input.gates.liquidity ? "通过" : "未通过"}`,
    `IV可读=${input.gates.ivReadable ? "通过" : "未通过"}`,
    `到期前无财报=${input.gates.noEarnings ? "通过" : "未通过"}`,
    `底线(亏得起/资金足/能讲清)=${input.gates.baseline ? "通过" : "未通过"}`,
  ].join("；");

  return `你现在是我的**开仓前魔鬼代言人（反方风控官）**。我正准备对 **${input.symbol}** 执行一笔交易，请你在我真正去富途下单前，站在**严厉反方视角**帮我挑刺、找盲点、查违纪。

> 硬约束：不要一味迎合我；优先找我可能忽略的尾部风险、事件风险、赔率陷阱与规则冲突；使用简体中文，简明有力。

## 一、FearDesk 实时信号与三闸门
- **标的 / 收盘价**：${input.symbol} / ${input.price != null ? `$${input.price.toFixed(2)}` : "未获取"}
- **FearDesk 恐慌分**：${input.fearScore != null ? `${input.fearScore} 分` : "未获取"}（≥75 为击球区，60–74 为底部区）
- **形态与筛选**：${input.form || "未知"} · ${input.assessment || "未知"}
- **近期财报窗口**：${input.earningsText || "未知"}
- **三闸门自检**：${gateText}

## 二、拟执行策略与参数
- **决策分支**：${input.branchLabel}
- **策略结构**：${input.strategyName}（方向：${input.direction}）
- **预计持有期 / DTE**：${input.holdingPeriod || "未填写"}
- **单笔最大可接受亏损**：${input.maxLoss ? `$${input.maxLoss} USD` : "未填写"}
- **五格算账结果**：${input.spreadSummary || "非价差结构或未填写五格参数"}

## 三、我的开仓理由与退出计划
- **开仓理由**：${input.thesis.trim() || "（尚未填写）"}
- **止盈 / 止损 / 退出计划**：${input.exitPlan.trim() || "（尚未填写）"}

## 四、交易规则库（/rules）核对情况
- **本次已勾选确认（${input.checkedRules.length} 条）**：${input.checkedRules.length ? input.checkedRules.join("；") : "无"}
- **尚未勾选的启用规则（${input.uncheckedRules.length} 条）**：${input.uncheckedRules.length ? input.uncheckedRules.slice(0, 12).join("；") : "全部已勾选"}

---

## 请你按以下结构给我 30 秒开仓前风控意见：
1. **3 个最致命的反方盲点**：如果这笔交易最终亏到最大止损，最可能死在哪个环节？
2. **规则与参数体检**：指出我未勾选的关键规则风险、DTE/财报冲突或赔率（50%–65% 甜蜜带 vs 75% 禁区）问题。
3. **最终建议**：明确给出「可以按计划小仓执行 / 建议先调整哪 1–2 个参数再开 / 建议直接放弃等待」三选一，并给出一句话核心理由。`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
