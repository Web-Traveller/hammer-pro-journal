/**
 * Pure domain utilities for Execution Fee Breakdown & Fee-Drag Diagnostics.
 * Aggregates session-level and multi-day fee buckets and detects fee-churn tickers.
 */

function toNum(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Aggregates brokerage commission, routing, clearing/regulatory fees, itemized charges,
 * fee % of gross, and highest fee-drag symbols across one or more session analytics objects.
 */
export function computeFeeAnalytics(daysInput, settings = {}, scope = 'session') {
  const days = Array.isArray(daysInput) ? daysInput.filter(Boolean) : (daysInput ? [daysInput] : []);
  const enableFees = Boolean(settings?.enableFees);
  const feeMode = settings?.feeMode || 'auto';
  const useAuto = feeMode !== 'manual';

  let grossPnl = 0;
  let totalFees = 0;
  let commission = 0;
  let routing = 0;
  let clearingReg = 0;
  let manualFees = 0;
  let roundTripShares = 0;
  let totalFills = 0;
  let sellFills = 0;
  let totalExecQty = 0;
  let exactBreakdownDays = 0;
  let dayNetFlippedRedCount = 0;

  let sec = 0;
  let taf = 0;
  let clr = 0;
  let cat = 0;
  let nscc = 0;

  const tickerAgg = new Map();

  for (const day of days) {
    const dayGross = day.grossPnl !== undefined ? toNum(day.grossPnl) : toNum(day.pnl);
    const dayFees = enableFees ? toNum(day.fees) : 0;
    const dayNet = dayGross - dayFees;
    const dayRt = toNum(day.roundTripShares);

    grossPnl += dayGross;
    totalFees += dayFees;
    roundTripShares += dayRt;

    if (enableFees && dayGross > 0 && dayNet < 0) {
      dayNetFlippedRedCount++;
    }

    const fb = day.feeBreakdown;
    if (enableFees && useAuto && fb && typeof fb.total === 'number') {
      exactBreakdownDays++;
      const dComm = toNum(fb.comm);
      const dEcn = toNum(fb.ecn);
      const dSec = toNum(fb.sec);
      const dTaf = toNum(fb.taf);
      const dClr = toNum(fb.clr);
      const dCat = toNum(fb.cat);
      const dNscc = toNum(fb.nscc);

      commission += dComm;
      routing += dEcn;
      sec += dSec;
      taf += dTaf;
      clr += dClr;
      cat += dCat;
      nscc += dNscc;
      clearingReg += dSec + dTaf + dClr + dCat + dNscc;

      totalFills += toNum(fb.totalFills) || toNum(day.totalFills) || toNum(day.totalOrders);
      sellFills += toNum(fb.sellFills);
      totalExecQty += toNum(fb.totalExecQty);
    } else if (enableFees) {
      manualFees += dayFees;
      totalFills += toNum(day.totalFills) || toNum(day.totalOrders);
    }

    for (const st of (day.stockBreakdown || [])) {
      if (!st || !st.symbol) continue;
      const stGross = st.grossPnl !== undefined ? toNum(st.grossPnl) : toNum(st.pnl);
      const stFees = enableFees ? toNum(st.fees) : 0;
      const existing = tickerAgg.get(st.symbol) || {
        symbol: st.symbol,
        grossPnl: 0,
        fees: 0,
        netPnl: 0,
        tradesCount: 0,
        roundTripShares: 0,
        comm: 0,
        ecn: 0,
        sec: 0,
        taf: 0,
        clr: 0,
        cat: 0,
        nscc: 0,
        hasExactBreakdown: false
      };
      existing.grossPnl += stGross;
      existing.fees += stFees;
      existing.netPnl = existing.grossPnl - existing.fees;
      existing.tradesCount += toNum(st.tradesCount);
      existing.roundTripShares += toNum(st.roundTripShares);

      const sfb = st.feeBreakdown;
      if (enableFees && useAuto && sfb && typeof sfb.total === 'number') {
        existing.hasExactBreakdown = true;
        existing.comm += toNum(sfb.comm);
        existing.ecn += toNum(sfb.ecn);
        existing.sec += toNum(sfb.sec);
        existing.taf += toNum(sfb.taf);
        existing.clr += toNum(sfb.clr);
        existing.cat += toNum(sfb.cat);
        existing.nscc += toNum(sfb.nscc);
      }

      tickerAgg.set(st.symbol, existing);
    }
  }

  const netPnl = grossPnl - totalFees;
  const hasExactBreakdown = enableFees && useAuto && exactBreakdownDays > 0;
  const feePer100Shares = roundTripShares > 0 ? (totalFees / roundTripShares) * 100 : 0;
  const feeShareOfGrossPct = grossPnl > 0 ? (totalFees / grossPnl) * 100 : null;

  let tickerNetFlippedRedCount = 0;
  const allTickers = [];
  for (const item of tickerAgg.values()) {
    const flippedRed = enableFees && item.grossPnl > 0 && item.netPnl < 0;
    if (flippedRed) tickerNetFlippedRedCount++;
    const feePctOfGross = item.grossPnl > 0 ? (item.fees / item.grossPnl) * 100 : null;
    allTickers.push({
      ...item,
      flippedRed,
      feePctOfGross
    });
  }

  const stockFeeDetails = [...allTickers].sort((a, b) => b.fees - a.fees);

  const highDragTickers = allTickers
    .filter(t => t.fees > 0 && (t.flippedRed || (t.feePctOfGross !== null && t.feePctOfGross >= 25) || t.fees >= 0.5))
    .sort((a, b) => {
      if (a.flippedRed !== b.flippedRed) return a.flippedRed ? -1 : 1;
      return b.fees - a.fees;
    })
    .slice(0, 5);

  return {
    enableFees,
    hasExactBreakdown,
    grossPnl,
    totalFees,
    netPnl,
    commission,
    routing,
    clearingReg,
    manualFees,
    roundTripShares,
    totalFills,
    sellFills,
    totalExecQty,
    feePer100Shares,
    feeShareOfGrossPct,
    netFlippedRedCount: scope === 'dashboard' ? dayNetFlippedRedCount : tickerNetFlippedRedCount,
    tickerNetFlippedRedCount,
    itemized: {
      comm: commission,
      ecn: routing,
      sec,
      taf,
      clr,
      cat,
      nscc,
      total: totalFees
    },
    stockFeeDetails,
    highDragTickers
  };
}
