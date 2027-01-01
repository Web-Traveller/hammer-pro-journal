import React from 'react';
import { DollarSign, AlertTriangle, TrendingDown } from 'lucide-react';

function fmtUsd(val, signed = false) {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toFixed(2);
  if (signed) {
    return `${num >= 0 ? '+' : '-'}$${abs}`;
  }
  return `$${abs}`;
}

export function FeeBreakdownCard({
  feeSummary,
  title = 'Cost Breakdown & Fee Drag',
  scope = 'session'
}) {
  if (!feeSummary || !feeSummary.enableFees || feeSummary.totalFees <= 0) {
    return null;
  }

  const {
    hasExactBreakdown,
    totalFees,
    commission,
    routing,
    clearingReg,
    feePer100Shares,
    feeShareOfGrossPct,
    netFlippedRedCount,
    highDragTickers
  } = feeSummary;

  const bucketTotal = commission + routing + clearingReg;
  const unitemizedFees = Math.max(0, totalFees - bucketTotal);
  const commPct = bucketTotal > 0 ? (commission / bucketTotal) * 100 : 0;
  const routePct = bucketTotal > 0 ? (routing / bucketTotal) * 100 : 0;
  const regPct = bucketTotal > 0 ? Math.max(0, 100 - commPct - routePct) : 0;

  return (
    <div className="card fee-breakdown-card" style={{ marginBottom: '1.5rem' }}>
      <div className="fee-breakdown-header">
        <div>
          <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <DollarSign size={17} color="#d97706" />
            {title}
          </span>
          <span className="fee-breakdown-sub">
            Total Paid: <strong style={{ color: 'var(--rose-text)' }}>-{fmtUsd(totalFees)}</strong>
            {' '}• Avg / 100 Shs: <strong>{fmtUsd(feePer100Shares)}</strong>
            {feeShareOfGrossPct !== null && (
              <> • Cost Ratio: <strong>{feeShareOfGrossPct.toFixed(1)}%</strong> of gross</>
            )}
          </span>
        </div>

        {netFlippedRedCount > 0 && (
          <span className="fee-flip-pill">
            <AlertTriangle size={13} />
            {netFlippedRedCount} {scope === 'dashboard' ? 'day(s)' : 'ticker(s)'} turned red after fees
          </span>
        )}
      </div>

      {hasExactBreakdown ? (
        <>
          <div className="fee-stacked-bar" aria-label="Fee breakdown bar">
            {commPct > 0 && <div className="fee-bar-seg fee-seg-comm" style={{ width: `${commPct}%` }} title={`Commission: ${fmtUsd(commission)} (${commPct.toFixed(1)}%)`} />}
            {routePct > 0 && <div className="fee-bar-seg fee-seg-route" style={{ width: `${routePct}%` }} title={`Routing: ${fmtUsd(routing)} (${routePct.toFixed(1)}%)`} />}
            {regPct > 0 && <div className="fee-bar-seg fee-seg-reg" style={{ width: `${regPct}%` }} title={`Clearing & Regulatory: ${fmtUsd(clearingReg)} (${regPct.toFixed(1)}%)`} />}
          </div>

          <div className="fee-buckets-grid">
            <div className="fee-bucket-item">
              <div className="fee-bucket-label">
                <span className="fee-dot fee-seg-comm" />
                Brokerage Commission
              </div>
              <div className="fee-bucket-val">-{fmtUsd(commission)}</div>
              <div className="fee-bucket-pct">{commPct.toFixed(1)}% of total fees</div>
            </div>

            <div className="fee-bucket-item">
              <div className="fee-bucket-label">
                <span className="fee-dot fee-seg-route" />
                Routing (ECN / Darkpool)
              </div>
              <div className="fee-bucket-val">-{fmtUsd(routing)}</div>
              <div className="fee-bucket-pct">{routePct.toFixed(1)}% of total fees</div>
            </div>

            <div className="fee-bucket-item">
              <div className="fee-bucket-label">
                <span className="fee-dot fee-seg-reg" />
                Clearing &amp; Regulatory
              </div>
              <div className="fee-bucket-val">-{fmtUsd(clearingReg)}</div>
              <div className="fee-bucket-pct">{regPct.toFixed(1)}% of total fees</div>
            </div>
          </div>

          {unitemizedFees > 0.01 && (
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.55rem' }}>
              Includes -{fmtUsd(unitemizedFees)} from earlier sessions without itemized venue details.
            </div>
          )}
        </>
      ) : (
        <div className="fee-manual-note">
          Flat per-share fee mode active — total estimated execution charges: <strong>-{fmtUsd(totalFees)}</strong>
        </div>
      )}

      {highDragTickers && highDragTickers.length > 0 && (
        <div className="fee-drag-section">
          <div className="fee-drag-title">
            <TrendingDown size={13} /> Highest Fee Drag Symbols
          </div>
          <div className="fee-drag-pills">
            {highDragTickers.map((t) => (
              <div key={t.symbol} className={`fee-drag-chip ${t.flippedRed ? 'is-flipped' : ''}`}>
                <span className="fee-drag-symbol">{t.symbol}</span>
                <span className="fee-drag-metrics">
                  Gross {fmtUsd(t.grossPnl, true)} → Net{' '}
                  <strong style={{ color: t.netPnl >= 0 ? 'var(--hero-green)' : 'var(--rose-text)' }}>
                    {fmtUsd(t.netPnl, true)}
                  </strong>
                  <span className="fee-drag-cost"> (Fees -{fmtUsd(t.fees)})</span>
                </span>
                {t.flippedRed && <span className="fee-drag-tag">Net Flip</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
