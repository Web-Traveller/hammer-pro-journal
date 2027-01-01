import React from 'react';
import { DollarSign } from 'lucide-react';
import { FeeBreakdownCard } from '../common/FeeBreakdownCard';

function fmtUsd4(val) {
  return `$${Math.abs(Number(val) || 0).toFixed(4)}`;
}

function fmtUsd2(val, signed = false) {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toFixed(2);
  if (signed) return `${num >= 0 ? '+$' : '-$'}${abs}`;
  return `$${abs}`;
}

export function SessionFeesTab({ sessionDate, analytics, settings = {} }) {
  const enableFees = Boolean(settings?.enableFees);
  const feeSummary = analytics?.feeAnalytics;

  if (!enableFees) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem' }}>
        <DollarSign size={24} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
        <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-main)' }}>
          Fee Calculation is Disabled
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Enable Trading Fees in Settings to view itemized brokerage, routing, regulatory, and clearing charges for this session.
        </p>
      </div>
    );
  }

  if (!feeSummary || feeSummary.totalFees <= 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem' }}>
        <p style={{ color: 'var(--text-muted)', margin: 0 }}>
          No execution fees recorded for {sessionDate}.
        </p>
      </div>
    );
  }

  const { itemized, hasExactBreakdown, totalFees, totalFills, sellFills, stockFeeDetails } = feeSummary;
  const bucketTotal = itemized.comm + itemized.ecn + itemized.sec + itemized.taf + itemized.clr + itemized.cat + itemized.nscc;
  const pctDenominator = bucketTotal > 0 ? bucketTotal : totalFees;

  const lineItems = [
    { key: 'comm', label: 'Brokerage Commission', scope: 'All executed shares', amount: itemized.comm, decimals: 4 },
    { key: 'ecn', label: 'Routing (ECN / Darkpool)', scope: 'Venue execution routing', amount: itemized.ecn, decimals: 4 },
    { key: 'sec', label: 'SEC Fee', scope: sellFills > 0 ? `Sell & short fills (${sellFills})` : 'Sell & short fills', amount: itemized.sec, decimals: 2 },
    { key: 'taf', label: 'FINRA TAF Fee', scope: sellFills > 0 ? `Sell & short fills (${sellFills})` : 'Sell & short fills', amount: itemized.taf, decimals: 2 },
    { key: 'clr', label: 'Clearing Fee', scope: 'All executed shares', amount: itemized.clr, decimals: 4 },
    { key: 'cat', label: 'CAT Fee', scope: 'Consolidated audit trail', amount: itemized.cat, decimals: 4 },
    { key: 'nscc', label: 'NSCC Fee', scope: totalFills > 0 ? `Settlement tickets (${totalFills} fills)` : 'Per execution fill', amount: itemized.nscc, decimals: 4 }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <FeeBreakdownCard
        feeSummary={feeSummary}
        title={`Session Cost Breakdown (${sessionDate})`}
        scope="session"
      />

      {hasExactBreakdown && (
        <div className="card">
          <div className="card-top" style={{ marginBottom: '0.85rem' }}>
            <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700 }}>
              Itemized Fee Schedule ({sessionDate})
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {totalFills} Fills • {(analytics?.roundTripShares || 0).toLocaleString()} Round-Trip Shares
            </span>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Charge Category</th>
                  <th>Applies To</th>
                  <th>Amount</th>
                  <th>% of Total Fees</th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((row) => {
                  const pct = pctDenominator > 0 ? (row.amount / pctDenominator) * 100 : 0;
                  return (
                    <tr key={row.key}>
                      <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>{row.label}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{row.scope}</td>
                      <td style={{ fontWeight: 700, color: 'var(--rose-text)', fontVariantNumeric: 'tabular-nums' }}>
                        -{row.decimals === 2 ? fmtUsd2(row.amount) : fmtUsd4(row.amount)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ width: '90px', height: '6px', backgroundColor: '#e5e7eb', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, backgroundColor: 'var(--hero-green)' }} />
                          </div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{pct.toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ backgroundColor: 'var(--bg-canvas)' }}>
                  <td colSpan={2} style={{ fontWeight: 800, color: 'var(--text-main)' }}>
                    Total Session Charges
                  </td>
                  <td style={{ fontWeight: 800, color: 'var(--rose-text)', fontSize: '0.96rem', fontVariantNumeric: 'tabular-nums' }}>
                    -{fmtUsd2(totalFees)}
                  </td>
                  <td style={{ fontWeight: 800 }}>100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {stockFeeDetails && stockFeeDetails.length > 0 && (
        <div className="card">
          <div className="card-top" style={{ marginBottom: '0.85rem' }}>
            <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700 }}>
              Per-Symbol Fee Breakdown ({sessionDate})
            </span>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Gross P&amp;L</th>
                  {hasExactBreakdown && (
                    <>
                      <th>Comm</th>
                      <th>ECN</th>
                      <th>SEC</th>
                      <th>TAF</th>
                      <th>Clr / CAT / NSCC</th>
                    </>
                  )}
                  <th>Total Fees</th>
                  <th>Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {stockFeeDetails.map((st) => {
                  const clrCatNscc = (st.clr || 0) + (st.cat || 0) + (st.nscc || 0);
                  return (
                    <tr key={st.symbol}>
                      <td style={{ fontWeight: 800, color: 'var(--text-main)' }}>{st.symbol}</td>
                      <td style={{ fontWeight: 700, color: st.grossPnl >= 0 ? 'var(--hero-green)' : 'var(--rose-text)' }}>
                        {fmtUsd2(st.grossPnl, true)}
                      </td>
                      {hasExactBreakdown && (
                        <>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtUsd4(st.comm)}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtUsd4(st.ecn)}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtUsd2(st.sec)}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtUsd2(st.taf)}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtUsd4(clrCatNscc)}</td>
                        </>
                      )}
                      <td style={{ fontWeight: 700, color: 'var(--rose-text)', fontVariantNumeric: 'tabular-nums' }}>
                        -{fmtUsd2(st.fees)}
                      </td>
                      <td style={{ fontWeight: 800, color: st.netPnl >= 0 ? 'var(--hero-green)' : 'var(--rose-text)' }}>
                        <span>{fmtUsd2(st.netPnl, true)}</span>
                        {st.flippedRed && (
                          <span className="fee-drag-tag" style={{ marginLeft: '0.45rem' }}>Net Flip</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
