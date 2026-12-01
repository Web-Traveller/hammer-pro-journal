import { describe, it, expect } from 'vitest';
import { compileSingleDayAnalytics } from '../src/parser.js';
import { createUSMarketDate } from '../src/services/timeService.js';
import { extractDaySummary, applyFeesToDayStats, getLogContentFingerprint } from '../src/utils/summaryUtils.js';

describe('summaryUtils', () => {
  it('extracts a compact fee-free summary and applies exact PropReports fees in O(1)', () => {
    const execs = [
      { symbol: 'AAPL', action: 'Bought', execQty: 100, execPrice: 150.00, dateObj: createUSMarketDate('2026-11-25', '09:30:05'), route: 'NSDQ', orderDesc: '' },
      { symbol: 'AAPL', action: 'Sold', execQty: 100, execPrice: 151.00, dateObj: createUSMarketDate('2026-11-25', '09:30:25'), route: 'ARCA', orderDesc: '' }
    ];
    const rawAnalysis = compileSingleDayAnalytics(execs, 0, false, 'US_EASTERN');
    expect(rawAnalysis).toBeTruthy();
    expect(rawAnalysis.grossPnl).toBeCloseTo(100, 2);
    expect(rawAnalysis.feeBreakdown).toBeTruthy();

    const fp = getLogContentFingerprint('sample-log');
    const summary = extractDaySummary(rawAnalysis, fp, 'YYYY-MM-DD', 'US_EASTERN');

    expect(summary).toBeTruthy();
    expect(summary.v).toBe(3);
    expect(summary.fingerprint).toBe(fp);
    expect(summary.grossPnl).toBeCloseTo(100, 2);
    expect(summary.roundTripShares).toBe(100);
    expect(summary.totalOrders).toBe(1);
    expect(summary.winningTrades).toBe(1);
    expect(summary.losingTrades).toBe(0);
    // Heavy arrays should not be persisted in summary
    expect(summary.intradayEquityCurve).toBeUndefined();
    expect(summary.allExecutions).toBeUndefined();
    expect(summary.stockBreakdown[0].matchedTrades).toBeUndefined();

    // Fees disabled
    const noFeeStats = applyFeesToDayStats(summary, 0.04, false);
    expect(noFeeStats.fees).toBe(0);
    expect(noFeeStats.pnl).toBeCloseTo(100, 2);
    expect(noFeeStats.netPnl).toBeCloseTo(100, 2);

    // Fees enabled (Auto mode) -> uses exact PropReports feeBreakdown (comm + ecn + sec + taf + clr + cat + nscc)
    const feeStats = applyFeesToDayStats(summary, 0.04, true, 'auto');
    expect(feeStats.fees).toBeCloseTo(summary.feeBreakdown.total, 2);
    expect(feeStats.netPnl).toBeCloseTo(100 - summary.feeBreakdown.total, 2);
    expect(feeStats.pnl).toBeCloseTo(100 - summary.feeBreakdown.total, 2);
    expect(feeStats.stockBreakdown[0].netPnl).toBeCloseTo(100 - summary.feeBreakdown.total, 2);

    // Fees enabled (Manual mode) -> uses flat feePerShare * roundTripShares ($0.04 * 100 = $4.00)
    const manualStats = applyFeesToDayStats(summary, 0.04, true, 'manual');
    expect(manualStats.fees).toBeCloseTo(4, 2);
    expect(manualStats.netPnl).toBeCloseTo(96, 2);
    expect(manualStats.stockBreakdown[0].netPnl).toBeCloseTo(96, 2);
  });
});
