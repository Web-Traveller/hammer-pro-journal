import { describe, it, expect } from 'vitest';
import { computeFeeAnalytics } from '../src/utils/feeAnalyticsUtils';

describe('computeFeeAnalytics', () => {
  it('aggregates commission, routing, and clearing/regulatory buckets in auto mode', () => {
    const day = {
      grossPnl: 12.0,
      fees: 2.08,
      roundTripShares: 100,
      totalOrders: 20,
      feeBreakdown: {
        comm: 0.58,
        ecn: 0.14,
        sec: 0.25,
        taf: 0.25,
        clr: 0.1,
        cat: 0.01,
        nscc: 0.75,
        total: 2.08,
        totalFills: 68
      },
      stockBreakdown: [
        { symbol: 'NVDA', grossPnl: 1.5, fees: 1.8, tradesCount: 12, roundTripShares: 60 },
        { symbol: 'AAPL', grossPnl: 10.5, fees: 0.28, tradesCount: 8, roundTripShares: 40 }
      ]
    };

    const res = computeFeeAnalytics([day], { enableFees: true, feeMode: 'auto' }, 'session');
    expect(res.hasExactBreakdown).toBe(true);
    expect(res.commission).toBeCloseTo(0.58, 4);
    expect(res.routing).toBeCloseTo(0.14, 4);
    expect(res.clearingReg).toBeCloseTo(1.36, 4);
    expect(res.totalFees).toBeCloseTo(2.08, 2);
    expect(res.netPnl).toBeCloseTo(9.92, 2);
    expect(res.netFlippedRedCount).toBe(1);
    expect(res.itemized.sec).toBeCloseTo(0.25, 2);
    expect(res.itemized.taf).toBeCloseTo(0.25, 2);
    expect(res.itemized.clr).toBeCloseTo(0.1, 4);
    expect(res.itemized.cat).toBeCloseTo(0.01, 4);
    expect(res.itemized.nscc).toBeCloseTo(0.75, 4);
    expect(res.stockFeeDetails[0].symbol).toBe('NVDA');
    expect(res.highDragTickers[0].symbol).toBe('NVDA');
    expect(res.highDragTickers[0].flippedRed).toBe(true);
  });

  it('tracks multi-day net flips on dashboard scope and handles manual mode', () => {
    const days = [
      { grossPnl: 1.5, fees: 2.0, roundTripShares: 50, stockBreakdown: [] },
      { grossPnl: 10.0, fees: 2.0, roundTripShares: 50, stockBreakdown: [] }
    ];

    const res = computeFeeAnalytics(days, { enableFees: true, feeMode: 'manual' }, 'dashboard');
    expect(res.hasExactBreakdown).toBe(false);
    expect(res.totalFees).toBeCloseTo(4.0, 2);
    expect(res.netFlippedRedCount).toBe(1);
    expect(res.feePer100Shares).toBeCloseTo(4.0, 2);
  });
});
