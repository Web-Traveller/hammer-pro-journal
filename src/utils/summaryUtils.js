/**
 * Per-Day Summary Cache Utilities
 * Extracts compact, fee-independent daily summaries from parseLogFile() results
 * and applies brokerage/fee rates in O(1) arithmetic without re-parsing raw logs.
 */

export function getLogContentFingerprint(str) {
  if (!str) return '0_0';
  let hash = 0;
  const sampleLen = Math.min(str.length, 500);
  for (let i = 0; i < sampleLen; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return `${str.length}_${hash}`;
}

/**
 * Extracts a compact, serializable, fee-free DaySummary from a parseLogFile() result.
 * Strips heavy arrays (matchedTrades, executions, intradayEquityCurve) so 250+ days
 * fit in ~100-200 KB and load in <5ms.
 */
export function extractDaySummary(analysis, fingerprint, dateFormat = 'DD-MM-YY', timezone = 'US_EASTERN') {
  if (!analysis || typeof analysis !== 'object') return null;

  let totalHoldSeconds = 0;
  let holdTradesCount = 0;

  const compactStocks = (analysis.stockBreakdown || []).map(s => {
    const entryDarkpools = new Set(s.entryDarkpools || []);
    const exitDarkpools = new Set(s.exitDarkpools || []);

    if (Array.isArray(s.executions)) {
      for (const ex of s.executions) {
        if (ex && ex.route && ex.isDarkpool) {
          if (ex.action === 'Bought') entryDarkpools.add(ex.route);
          else exitDarkpools.add(ex.route);
        }
      }
    }

    if (Array.isArray(s.matchedTrades) && s.matchedTrades.length > 0) {
      for (const t of s.matchedTrades) {
        holdTradesCount++;
        totalHoldSeconds += (t.holdingSeconds || 0);
      }
    } else if (s.avgHoldTime && s.tradesCount) {
      holdTradesCount += s.tradesCount;
      totalHoldSeconds += s.avgHoldTime * s.tradesCount;
    }

    const wins = s.matchedTrades && s.matchedTrades.length > 0
      ? s.matchedTrades.filter(t => (t.pnl || 0) > 0).length
      : (s.wins !== undefined
        ? s.wins
        : (s.winRate !== undefined
          ? Math.round((s.winRate / 100) * (s.tradesCount || 1))
          : ((s.pnl || 0) > 0 ? (s.tradesCount || 1) : 0)));

    const buys = Array.isArray(s.executions) ? s.executions.filter(e => e.action === 'Bought') : [];
    const sells = Array.isArray(s.executions) ? s.executions.filter(e => e.action === 'Sold') : [];
    const buyQty = buys.reduce((a, b) => a + (b.execQty || 0), 0);
    const sellQty = sells.reduce((a, b) => a + (b.execQty || 0), 0);
    const avgBuyPrice = buyQty > 0
      ? buys.reduce((a, b) => a + (b.execPrice || 0) * (b.execQty || 0), 0) / buyQty
      : (s.avgBuyPrice || 0);
    const avgSellPrice = sellQty > 0
      ? sells.reduce((a, b) => a + (b.execPrice || 0) * (b.execQty || 0), 0) / sellQty
      : (s.avgSellPrice || 0);

    return {
      symbol: s.symbol,
      pnl: s.grossPnl !== undefined ? s.grossPnl : (s.pnl || 0),
      totalQty: s.totalQty || 0,
      roundTripShares: s.roundTripShares || 0,
      tradesCount: s.tradesCount || 0,
      wins,
      winRate: s.winRate || 0,
      avgBuyPrice,
      avgSellPrice,
      avgHoldTime: s.avgHoldTime || 0,
      darkpoolVolume: s.darkpoolVolume || 0,
      entryDarkpools: Array.from(entryDarkpools),
      exitDarkpools: Array.from(exitDarkpools),
      feeBreakdown: s.feeBreakdown || null
    };
  });

  // Fallback hold time if stockBreakdown had no matchedTrades
  if (holdTradesCount === 0 && analysis.avgHoldTime && analysis.totalOrders) {
    holdTradesCount = analysis.totalOrders;
    totalHoldSeconds = analysis.avgHoldTime * analysis.totalOrders;
  }

  const rawSlots = analysis.stockTimeMatrix?.overallSlots || analysis.timeOfDayAnalytics || {};
  const compactSlots = {};
  for (const [slotKey, slot] of Object.entries(rawSlots)) {
    if (!slot || !slot.tradesCount) continue;
    compactSlots[slotKey] = {
      slotKey,
      slotLabel: slot.slotLabel || slot.hourLabel || slotKey,
      pnl: slot.pnl || 0,
      tradesCount: slot.tradesCount || 0,
      wins: slot.wins !== undefined ? slot.wins : (slot.winningTrades || 0),
      volume: slot.volume || 0
    };
  }

  const grossPnl = analysis.grossPnl !== undefined ? analysis.grossPnl : (analysis.pnl || 0);

  return {
    v: 3,
    fingerprint: fingerprint || '0_0',
    dateFormat,
    timezone,
    isManualSummary: !!analysis.isManualSummary,
    grossPnl,
    grossProfit: analysis.grossProfit !== undefined ? analysis.grossProfit : (grossPnl > 0 ? grossPnl : 0),
    grossLoss: analysis.grossLoss !== undefined ? analysis.grossLoss : (grossPnl < 0 ? Math.abs(grossPnl) : 0),
    roundTripShares: analysis.roundTripShares || 0,
    totalVolume: analysis.totalVolume || (analysis.roundTripShares ? analysis.roundTripShares * 2 : 0),
    totalOrders: analysis.totalOrders || 0,
    winningTrades: analysis.winningTrades || 0,
    losingTrades: analysis.losingTrades || 0,
    winSharesTotal: analysis.winSharesTotal || 0,
    lossSharesTotal: analysis.lossSharesTotal || 0,
    totalHoldSeconds,
    holdTradesCount,
    feeBreakdown: analysis.feeBreakdown || null,
    longStats: analysis.longStats || { count: 0, pnl: 0 },
    shortStats: analysis.shortStats || { count: 0, pnl: 0 },
    symbols: analysis.symbols || compactStocks.map(s => s.symbol),
    stockBreakdown: compactStocks,
    ecnBreakdown: (analysis.ecnBreakdown || []).map(e => ({
      route: e.route,
      isDarkpool: !!e.isDarkpool,
      volume: e.volume || 0,
      fills: e.fills || 0
    })),
    timeOfDayAnalytics: compactSlots
  };
}

/**
 * Applies either PropReports Auto feeBreakdown or Manual flat feePerShare
 * to a DaySummary or full parseLogFile result in <0.01ms.
 */
export function applyFeesToDayStats(day, feePerShare = 0.04, enableFees = false, feeMode = 'auto') {
  if (!day) return null;
  const rate = Number(feePerShare) || 0;
  const rtShares = day.roundTripShares || 0;
  const useAuto = feeMode !== 'manual';
  const hasExactBreakdown = useAuto && day.feeBreakdown && typeof day.feeBreakdown.total === 'number';
  const fees = enableFees
    ? (hasExactBreakdown ? day.feeBreakdown.total : rtShares * rate)
    : 0;
  const grossPnl = day.grossPnl !== undefined ? day.grossPnl : (day.pnl || 0);
  const netPnl = grossPnl - fees;

  const stockBreakdown = (day.stockBreakdown || []).map(s => {
    const sGross = s.grossPnl !== undefined ? s.grossPnl : (s.pnl || 0);
    const sHasExact = useAuto && s.feeBreakdown && typeof s.feeBreakdown.total === 'number';
    const sFees = enableFees
      ? (sHasExact ? s.feeBreakdown.total : (s.roundTripShares || 0) * rate)
      : 0;
    return {
      ...s,
      pnl: sGross,
      grossPnl: sGross,
      netPnl: sGross - sFees,
      fees: sFees
    };
  });

  return {
    ...day,
    pnl: enableFees ? netPnl : grossPnl,
    grossPnl,
    netPnl,
    fees,
    stockBreakdown,
    stockTimeMatrix: day.stockTimeMatrix || { overallSlots: day.timeOfDayAnalytics || {} }
  };
}
