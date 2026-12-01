import { describe, it, expect } from 'vitest';
import { computeExecutionFees, getRouteEcnRate } from '../src/utils/feeEngine.js';

describe('PropReports Exact Fee Engine', () => {
  it('computes exact comm, sec, taf, clr, cat, nscc on a 1-share sell fill', () => {
    const execs = [
      { action: 'Sold', execQty: 1, execPrice: 150.0, route: 'NHDO' }
    ];
    const fees = computeExecutionFees(execs);

    expect(fees.comm).toBeCloseTo(0.0058, 4);
    expect(fees.sec).toBeCloseTo(0.01, 2);   // CEIL(1 * 150 * 0.0000206, 0.01) = $0.01
    expect(fees.taf).toBeCloseTo(0.01, 2);   // CEIL(1 * 0.000195, 0.01) = $0.01
    expect(fees.clr).toBeCloseTo(0.001, 4);
    expect(fees.cat).toBeCloseTo(0.0000, 4); // ROUND(0.000048, 4) = 0.0000
    expect(fees.nscc).toBeCloseTo(0.009, 4);
    expect(fees.ecn).toBeCloseTo(0.0028, 4); // NHDO flat +0.0028/sh
  });

  it('matches observed SEC, TAF, CLR, CAT, NSCC on large sell fills', () => {
    // 880 sh x $155.41 -> SEC = $2.82, TAF = $0.18, CLR = $0.88, CAT = $0.0422, NSCC = $0.009
    const execs = [
      { action: 'Sold', execQty: 880, execPrice: 155.41, route: 'NSDQ' }
    ];
    const fees = computeExecutionFees(execs);

    expect(fees.sec).toBeCloseTo(2.82, 2);
    expect(fees.taf).toBeCloseTo(0.18, 2);
    expect(fees.clr).toBeCloseTo(0.88, 4);
    expect(fees.cat).toBeCloseTo(0.0422, 4);
    expect(fees.nscc).toBeCloseTo(0.009, 4);
    expect(fees.comm).toBeCloseTo(5.06, 2);
  });

  it('reproduces NECI002240A2 2026-11-20 scale (55 fills, 86 shares, 26 sells)', () => {
    // Construct 29 buys + 26 sells = 55 fills totaling 86 shares
    const execs = [];
    for (let i = 0; i < 29; i++) {
      execs.push({ action: 'Bought', execQty: i < 14 ? 2 : 1, execPrice: 50, route: 'NSDQ' });
    }
    for (let i = 0; i < 26; i++) {
      execs.push({ action: 'Sold', execQty: i < 17 ? 2 : 1, execPrice: 50, route: 'NSDQ' });
    }
    // 14*2 + 15*1 = 43 bought; 17*2 + 9*1 = 43 sold -> 86 total shares, 55 fills
    const fees = computeExecutionFees(execs);
    expect(fees.totalFills).toBe(55);
    expect(fees.sellFills).toBe(26);
    expect(fees.totalExecQty).toBe(86);
    expect(fees.nscc).toBeCloseTo(0.495, 4);
    expect(fees.clr).toBeCloseTo(0.086, 4);
    expect(fees.sec).toBeCloseTo(0.26, 2);
    expect(fees.taf).toBeCloseTo(0.26, 2);
    expect(fees.comm).toBeCloseTo(0.4962, 2);
  });

  it('applies main-market empirical route ECN rates and NQPX/AMEX rebates', () => {
    expect(getRouteEcnRate('NHDO')).toBe(0.0028);
    expect(getRouteEcnRate('IEXG')).toBe(0.00132);
    expect(getRouteEcnRate('ARCA')).toBe(0.000394);
    expect(getRouteEcnRate('NQPX')).toBe(-0.000849);
  });
});
