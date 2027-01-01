import React, { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import {
  ChevronLeft,
  ChevronRight,
  Percent,
  Layers,
  Clock,
  Award,
  ChevronDown,
  ChevronUp,
  Share2,
  CalendarDays
} from 'lucide-react';
import { formatDisplayDate } from '../../services/timeService';
import { getIntradayChartOptions, getEquityGradient } from '../../utils/chartConfig';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function getMonthGrid(year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  const startDay = new Date(year, month, 1).getDay();
  const cells = [];
  for (let i = 0; i < startDay; i++) cells.push({ dayNum: null, dateStr: null });
  for (let d = 1; d <= days; d++) {
    cells.push({
      dayNum: d,
      dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    });
  }
  return cells;
}

export function MobilePulseView({
  sessionDate,
  setSessionDate,
  availableDates = [],
  dailyStatsMap = {},
  analytics,
  isLoadingSession = false,
  timezone,
  sessionScreenshots = [],
  onOpenLightbox,
  archivedJournalNote = '',
  onOpenShareModal
}) {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [popYear, setPopYear] = useState(() => new Date().getFullYear());
  const [popMonth, setPopMonth] = useState(() => new Date().getMonth());
  const [subTab, setSubTab] = useState('overview'); // 'overview' | 'stocks' | 'notes'
  const [expandedStock, setExpandedStock] = useState(null);

  const effectiveDate = sessionDate && availableDates.includes(sessionDate)
    ? sessionDate
    : (availableDates.length > 0 ? availableDates[0] : sessionDate);

  useEffect(() => {
    if (!effectiveDate) return;
    const d = new Date(`${effectiveDate}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      setPopYear(d.getFullYear());
      setPopMonth(d.getMonth());
    }
  }, [effectiveDate]);

  const currentIndex = availableDates.indexOf(effectiveDate);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < availableDates.length - 1;

  const handlePrev = () => {
    if (hasPrev) setSessionDate(availableDates[currentIndex - 1]);
  };

  const handleNext = () => {
    if (hasNext) setSessionDate(availableDates[currentIndex + 1]);
  };

  if (isLoadingSession) {
    return (
      <div className="mobile-view-container">
        <div className="mobile-skeleton" style={{ height: '48px' }} />
        <div className="mobile-skeleton" style={{ height: '145px' }} />
        <div className="mobile-metrics-grid">
          <div className="mobile-skeleton" style={{ height: '76px' }} />
          <div className="mobile-skeleton" style={{ height: '76px' }} />
          <div className="mobile-skeleton" style={{ height: '76px' }} />
          <div className="mobile-skeleton" style={{ height: '76px' }} />
        </div>
        <div className="mobile-skeleton" style={{ height: '180px' }} />
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="mobile-view-container" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
          No Session Loaded
        </div>
        <div style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '1.5rem' }}>
          {availableDates.length > 0
            ? 'Tap below to open your latest session.'
            : 'Sync your cloud account from Settings to view sessions imported on desktop.'}
        </div>
        {availableDates.length > 0 && (
          <button
            className="mobile-btn-primary"
            style={{ maxWidth: '280px', margin: '0 auto' }}
            onClick={() => setSessionDate(availableDates[0])}
            type="button"
          >
            Load Latest Session ({availableDates[0]})
          </button>
        )}
      </div>
    );
  }

  const netPnl = analytics.netPnl ?? analytics.pnl ?? 0;
  const grossPnl = analytics.grossPnl ?? analytics.pnl ?? 0;
  const fees = analytics.fees ?? 0;
  const totalOrders = analytics.totalOrders ?? analytics.tradesCount ?? (analytics.matchedTrades ? analytics.matchedTrades.length : 0);
  const totalShares = analytics.totalShares ?? analytics.totalVolume ?? (analytics.roundTripShares ? analytics.roundTripShares * 2 : 0);
  const winRate = analytics.winRate !== undefined
    ? analytics.winRate
    : (totalOrders > 0 && analytics.winTradesCount !== undefined
        ? (analytics.winTradesCount / totalOrders) * 100
        : (netPnl > 0 ? 100 : 0));
  const profitFactor = analytics.profitFactor ?? 0;
  const avgHoldTime = analytics.avgHoldTime ?? 0;
  const darkpoolVolume = analytics.dayDarkpoolVolume ?? (analytics.stockDarkpoolSummary ? analytics.stockDarkpoolSummary.reduce((a, b) => a + (b.darkpoolVolume || 0), 0) : 0);
  const darkpoolRatio = totalShares > 0 ? (darkpoolVolume / totalShares) * 100 : 0;
  const stockBreakdown = analytics.stockBreakdown || [];
  const curvePoints = analytics.intradayEquityCurve || analytics.intradayPnl || [];

  const isGreen = netPnl > 0;
  const isRed = netPnl < 0;
  const heroClass = isGreen ? 'profit' : isRed ? 'loss' : 'neutral';

  const chartData = {
    labels: curvePoints.map((p) => p.timeLabel || p.time || ''),
    datasets: [
      {
        data: curvePoints.map((p) => p.execPnl ?? p.cumulativePnl ?? 0),
        borderColor: isGreen ? '#059669' : '#e11d48',
        backgroundColor: (context) => getEquityGradient(context),
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0.25,
        fill: true
      }
    ]
  };

  return (
    <div className="mobile-view-container">
      {/* DATE SELECTOR BAR */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        padding: '0.5rem 0.75rem',
        borderRadius: '0.9rem',
        border: '1px solid #e2e8f0'
      }}>
        <button
          className="mobile-pill-btn"
          onClick={handleNext}
          disabled={!hasNext}
          style={{ opacity: hasNext ? 1 : 0.35, padding: '0.3rem 0.55rem' }}
          type="button"
        >
          <ChevronLeft size={16} /> Older
        </button>

        <button
          onClick={() => setShowDatePicker(p => !p)}
          style={{ background: 'none', border: 'none', textAlign: 'center', cursor: 'pointer', padding: '2px 6px' }}
          type="button"
        >
          <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
            <CalendarDays size={14} color="#064e3b" />
            <span>{formatDisplayDate(effectiveDate)}</span>
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
            {effectiveDate} · {timezone === 'US_EASTERN' ? 'ET' : 'IST'}
          </div>
        </button>

        <button
          className="mobile-pill-btn"
          onClick={handlePrev}
          disabled={!hasPrev}
          style={{ opacity: hasPrev ? 1 : 0.35, padding: '0.3rem 0.55rem' }}
          type="button"
        >
          Newer <ChevronRight size={16} />
        </button>
      </div>

      {/* MONTH CALENDAR POPOVER */}
      {showDatePicker && (
        <div className="mobile-cal-popover">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <button
              type="button"
              className="mobile-pill-btn"
              onClick={() => {
                if (popMonth === 0) { setPopMonth(11); setPopYear(y => y - 1); }
                else setPopMonth(m => m - 1);
              }}
            >
              <ChevronLeft size={14} />
            </button>
            <span style={{ fontSize: '0.88rem', fontWeight: 800 }}>{MONTH_NAMES[popMonth]} {popYear}</span>
            <button
              type="button"
              className="mobile-pill-btn"
              onClick={() => {
                if (popMonth === 11) { setPopMonth(0); setPopYear(y => y + 1); }
                else setPopMonth(m => m + 1);
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <div className="mobile-calendar-grid">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => (
              <div key={w} className="mobile-weekday-header">{w}</div>
            ))}
            {getMonthGrid(popYear, popMonth).map((cell, idx) => {
              if (!cell.dayNum) return <div key={`e-${idx}`} />;
              const st = dailyStatsMap[cell.dateStr];
              const has = Boolean(st);
              const val = has ? (st.netPnl ?? st.pnl ?? 0) : 0;
              const isSel = cell.dateStr === effectiveDate;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={!has}
                  className={`mobile-cal-cell ${isSel ? 'selected' : ''}`}
                  style={{
                    backgroundColor: isSel ? '#064e3b' : (has ? (val >= 0 ? '#d1fae5' : '#ffe4e6') : '#ffffff'),
                    color: isSel ? '#ffffff' : (has ? (val >= 0 ? '#065f46' : '#9f1239') : '#94a3b8'),
                    border: '1px solid #e2e8f0'
                  }}
                  onClick={() => {
                    if (has) {
                      setSessionDate(cell.dateStr);
                      setShowDatePicker(false);
                    }
                  }}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* READ-ONLY SESSION SUB-TABS & SHARE BUTTON */}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <div className="mobile-seg-bar" style={{ flex: 1 }}>
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'stocks', label: `Stocks (${stockBreakdown.length})` },
            { id: 'notes', label: 'Notes & Pics' }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              className={`mobile-seg-btn ${subTab === t.id ? 'active' : ''}`}
              onClick={() => setSubTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {onOpenShareModal && (
          <button
            type="button"
            className="mobile-pill-btn"
            style={{ padding: '0.45rem 0.65rem', background: '#064e3b', color: '#ffffff', borderColor: '#064e3b' }}
            onClick={onOpenShareModal}
            aria-label="Share session card"
          >
            <Share2 size={14} />
          </button>
        )}
      </div>

      {subTab === 'overview' && (
        <>
          <div className={`mobile-hero-card ${heroClass}`}>
            <div className="mobile-hero-top">
              <span className="mobile-hero-tag">
                {isGreen ? 'WINNING SESSION' : isRed ? 'LOSING SESSION' : 'BREAK EVEN'}
              </span>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, opacity: 0.9 }}>
                {totalOrders} Trades
              </span>
            </div>

            <div className="mobile-hero-pnl-group">
              <span className="mobile-hero-label">Net Realized P&amp;L</span>
              <div className="mobile-hero-value">
                {netPnl >= 0
                  ? `+$${netPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : `-$${Math.abs(netPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </div>
            </div>

            <div className="mobile-hero-footer">
              <span>Gross: <strong>${grossPnl.toFixed(2)}</strong> · Fees: <strong>${fees.toFixed(2)}</strong></span>
              <span><strong>{totalShares.toLocaleString()} sh</strong></span>
            </div>
          </div>

          <div className="mobile-metrics-grid">
            <div className="mobile-metric-card">
              <div className="mobile-metric-header">
                <span>Win Rate</span>
                <Percent size={14} color="#059669" />
              </div>
              <div className="mobile-metric-val" style={{ color: winRate >= 50 ? '#059669' : '#e11d48' }}>
                {Number(winRate).toFixed(1)}%
              </div>
            </div>

            <div className="mobile-metric-card">
              <div className="mobile-metric-header">
                <span>Profit Factor</span>
                <Award size={14} color="#0284c7" />
              </div>
              <div className="mobile-metric-val" style={{ color: Number(profitFactor) >= 1.5 ? '#0284c7' : 'inherit' }}>
                {Number(profitFactor) >= 99 ? '∞' : Number(profitFactor).toFixed(2)}
              </div>
            </div>

            <div className="mobile-metric-card">
              <div className="mobile-metric-header">
                <span>Avg Hold Time</span>
                <Clock size={14} color="#7c3aed" />
              </div>
              <div className="mobile-metric-val" style={{ fontSize: '1.08rem' }}>
                {avgHoldTime ? `${Math.round(avgHoldTime)}s` : 'N/A'}
              </div>
            </div>

            <div className="mobile-metric-card">
              <div className="mobile-metric-header">
                <span>Darkpool Ratio</span>
                <Layers size={14} color="#d97706" />
              </div>
              <div className="mobile-metric-val" style={{ color: '#d97706' }}>
                {Number(darkpoolRatio).toFixed(1)}%
              </div>
            </div>
          </div>

          {curvePoints.length > 0 && (
            <div className="mobile-chart-card">
              <div className="mobile-chart-header">
                <span>Intraday Equity Curve</span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: isGreen ? '#059669' : '#e11d48' }}>
                  {isGreen ? 'Profitable Day' : 'Drawdown Day'}
                </span>
              </div>
              <div className="mobile-chart-canvas">
                <Line data={chartData} options={getIntradayChartOptions(curvePoints)} />
              </div>
            </div>
          )}

          {stockBreakdown.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Stock Breakdown ({stockBreakdown.length} Tickers)
              </div>
              <div className="mobile-stock-list">
                {stockBreakdown.map((s) => {
                  const stockNet = s.netPnl ?? s.pnl ?? 0;
                  const stockGreen = stockNet >= 0;
                  const isExpanded = expandedStock === s.symbol;

                  return (
                    <div
                      key={s.symbol}
                      className="mobile-stock-row"
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.45rem' }}
                      onClick={() => setExpandedStock(isExpanded ? null : s.symbol)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div className="mobile-stock-sym" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {s.symbol}
                            {isExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                          </div>
                          <div className="mobile-stock-shares">
                            {(s.roundTripShares || s.totalShares || 0).toLocaleString()} sh · {s.tradesCount || 0} trades · {(s.winRate || 0).toFixed(0)}% win
                          </div>
                        </div>
                        <div className="mobile-stock-pnl" style={{ color: stockGreen ? '#059669' : '#e11d48' }}>
                          {stockGreen ? `+$${stockNet.toFixed(2)}` : `-$${Math.abs(stockNet).toFixed(2)}`}
                        </div>
                      </div>

                      {isExpanded && s.executions && s.executions.length > 0 && (
                        <div style={{
                          marginTop: '0.4rem',
                          paddingTop: '0.45rem',
                          borderTop: '1px solid #e2e8f0',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.3rem'
                        }}>
                          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b' }}>
                            Execution Fills ({s.executions.length})
                          </div>
                          {s.executions.map((exec, eIdx) => (
                            <div key={eIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                              <span style={{ color: exec.action === 'Bought' ? '#059669' : '#e11d48', fontWeight: 700 }}>
                                {exec.action} {exec.execQty} @ ${exec.execPrice?.toFixed(2)}
                              </span>
                              <span style={{ color: '#64748b' }}>
                                {exec.timeStr || exec.timeLabel || ''} ({exec.route || 'DIRECT'})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {subTab === 'stocks' && (
        <div className="mobile-stock-list">
          {stockBreakdown.length === 0 ? (
            <div className="mobile-card" style={{ textAlign: 'center', color: '#64748b' }}>
              No stock breakdown recorded for this session.
            </div>
          ) : (
            stockBreakdown.map((s) => {
              const stockNet = s.netPnl ?? s.pnl ?? 0;
              const stockGreen = stockNet >= 0;
              const isExpanded = expandedStock === s.symbol;

              return (
                <div
                  key={s.symbol}
                  className="mobile-stock-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.45rem' }}
                  onClick={() => setExpandedStock(isExpanded ? null : s.symbol)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="mobile-stock-sym" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {s.symbol}
                        {isExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                      </div>
                      <div className="mobile-stock-shares">
                        {(s.roundTripShares || s.totalShares || 0).toLocaleString()} sh · {s.tradesCount || 0} trades · {(s.winRate || 0).toFixed(0)}% win
                      </div>
                    </div>
                    <div className="mobile-stock-pnl" style={{ color: stockGreen ? '#059669' : '#e11d48' }}>
                      {stockGreen ? `+$${stockNet.toFixed(2)}` : `-$${Math.abs(stockNet).toFixed(2)}`}
                    </div>
                  </div>

                  {isExpanded && s.executions && s.executions.length > 0 && (
                    <div style={{
                      marginTop: '0.4rem',
                      paddingTop: '0.45rem',
                      borderTop: '1px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.3rem'
                    }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b' }}>
                        Execution Fills ({s.executions.length})
                      </div>
                      {s.executions.map((exec, eIdx) => (
                        <div key={eIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                          <span style={{ color: exec.action === 'Bought' ? '#059669' : '#e11d48', fontWeight: 700 }}>
                            {exec.action} {exec.execQty} @ ${exec.execPrice?.toFixed(2)}
                          </span>
                          <span style={{ color: '#64748b' }}>
                            {exec.timeStr || exec.timeLabel || ''} ({exec.route || 'DIRECT'})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'notes' && (
        <>
          <div className="mobile-card">
            <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0f172a' }}>Session Note</div>
            {archivedJournalNote && archivedJournalNote.trim() ? (
              <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {archivedJournalNote}
              </div>
            ) : (
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>No journal note saved for {effectiveDate}.</div>
            )}
          </div>

          <div className="mobile-card">
            <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0f172a' }}>
              Screenshots ({sessionScreenshots ? sessionScreenshots.length : 0})
            </div>

            {sessionScreenshots && sessionScreenshots.length > 0 ? (
              <div className="mobile-shots-grid">
                {sessionScreenshots.map((img, idx) => (
                  <div key={idx} className="mobile-shot-thumb" onClick={() => onOpenLightbox?.(img.dataUrl)}>
                    <img src={img.dataUrl} alt={`Screenshot ${idx + 1}`} />
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                No closing screenshots attached for this session.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
