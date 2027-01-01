import React, { useState, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

function getCellTone(pnlVal, hasStats) {
  if (!hasStats) return { bg: '#f8fafc', text: '#94a3b8', sub: '#94a3b8', border: '#f1f5f9' };
  if (pnlVal > 300) return { bg: '#059669', text: '#ffffff', sub: '#d1fae5', border: '#047857' };
  if (pnlVal > 100) return { bg: '#10b981', text: '#ffffff', sub: '#ecfdf5', border: '#059669' };
  if (pnlVal > 0) return { bg: '#d1fae5', text: '#065f46', sub: '#047857', border: '#a7f3d0' };
  if (pnlVal === 0) return { bg: '#e2e8f0', text: '#334155', sub: '#64748b', border: '#cbd5e1' };
  if (pnlVal > -100) return { bg: '#ffe4e6', text: '#9f1239', sub: '#be123c', border: '#fecdd3' };
  if (pnlVal > -300) return { bg: '#f43f5e', text: '#ffffff', sub: '#ffe4e6', border: '#e11d48' };
  return { bg: '#e11d48', text: '#ffffff', sub: '#ffe4e6', border: '#be123c' };
}

function fmtCompactUsd(val, signed = true) {
  const num = Number(val) || 0;
  const abs = Math.abs(num);
  const str = abs >= 100 ? abs.toFixed(0) : abs.toFixed(2);
  if (!signed) return `$${str}`;
  return `${num >= 0 ? '+$' : '-$'}${str}`;
}

export function HeatmapView({
  heatmapData,
  heatmapActiveOnly,
  setHeatmapActiveOnly,
  dailyStatsMap,
  onSelectDate,
  selectedHeatmapYear,
  setSelectedHeatmapYear,
  availableYears = [],
  settings = {}
}) {
  const currentYear = selectedHeatmapYear || new Date().getFullYear();
  const [pnlMode, setPnlMode] = useState(settings?.enableFees ? 'net' : 'gross');

  useEffect(() => {
    setPnlMode(settings?.enableFees ? 'net' : 'gross');
  }, [settings?.enableFees]);

  const showNet = pnlMode === 'net';

  const getDayValues = (dateStr) => {
    const stat = dateStr ? dailyStatsMap[dateStr] : null;
    if (!stat) return null;
    const gross = stat.grossPnl !== undefined ? Number(stat.grossPnl) : Number(stat.pnl || 0);
    const fees = settings?.enableFees ? Number(stat.fees || 0) : 0;
    const net = stat.netPnl !== undefined ? Number(stat.netPnl) : (gross - fees);
    return {
      stat,
      pnl: showNet ? net : gross,
      fees,
      trades: stat.totalOrders || 0
    };
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={18} color="var(--hero-green)" />
            <span>{currentYear} Daily Trading Calendar</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', backgroundColor: '#f1f5f9', borderRadius: '999px', padding: '2px 6px' }}>
            <button
              className="popover-month-nav"
              style={{ padding: '2px' }}
              onClick={() => setSelectedHeatmapYear(currentYear - 1)}
              title="Previous Year"
            >
              <ChevronLeft size={14} />
            </button>
            <select
              value={currentYear}
              onChange={(e) => setSelectedHeatmapYear(parseInt(e.target.value, 10))}
              style={{
                background: 'transparent',
                border: 'none',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--text-main)',
                cursor: 'pointer',
                outline: 'none',
                padding: '0 4px'
              }}
            >
              {availableYears.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              className="popover-month-nav"
              style={{ padding: '2px' }}
              onClick={() => setSelectedHeatmapYear(currentYear + 1)}
              title="Next Year"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <div className="segmented-pill-group">
            <button
              type="button"
              className={`segmented-pill-btn ${showNet ? 'active' : ''}`}
              onClick={() => setPnlMode('net')}
            >
              Net P&amp;L
            </button>
            <button
              type="button"
              className={`segmented-pill-btn ${!showNet ? 'active' : ''}`}
              onClick={() => setPnlMode('gross')}
            >
              Gross P&amp;L
            </button>
          </div>

          <button className="btn btn-secondary" onClick={() => setHeatmapActiveOnly(!heatmapActiveOnly)}>
            {heatmapActiveOnly ? 'Show All 12 Months' : 'Show Active Months Only'}
          </button>
        </div>
      </div>

      <div className="heatmap-months-grid">
        {heatmapData.map(m => {
          const paddedDays = [...m.days];
          while (paddedDays.length % 7 !== 0) {
            paddedDays.push({ dayNum: null, dateStr: null });
          }

          let monthPnl = 0;
          let monthFees = 0;
          let greenDays = 0;
          let redDays = 0;

          const weeks = [];
          for (let i = 0; i < paddedDays.length; i += 7) {
            const slice = paddedDays.slice(i, i + 7);
            let weekPnl = 0;
            let weekFees = 0;
            let hasWeekTrades = false;

            slice.forEach(d => {
              const vals = getDayValues(d.dateStr);
              if (vals) {
                hasWeekTrades = true;
                weekPnl += vals.pnl;
                weekFees += vals.fees;
                monthPnl += vals.pnl;
                monthFees += vals.fees;
                if (vals.pnl > 0) greenDays++;
                else if (vals.pnl < 0) redDays++;
              }
            });

            weeks.push({ days: slice, weekPnl, weekFees, hasWeekTrades });
          }

          return (
            <div key={m.monthIndex} className="card heatmap-month-card">
              <div className="heatmap-month-header">
                <div>
                  <span className="heatmap-month-title">{m.name}</span>
                  {m.hasData && (
                    <span className="heatmap-month-wl">{greenDays}W / {redDays}L</span>
                  )}
                </div>
                {m.hasData && (
                  <div className="heatmap-month-totals">
                    <span style={{ color: monthPnl >= 0 ? 'var(--hero-green)' : 'var(--rose-text)', fontWeight: 800 }}>
                      {monthPnl >= 0 ? '+' : '-'}${Math.abs(monthPnl).toFixed(2)}
                    </span>
                    {monthFees > 0 && (
                      <span className="heatmap-month-fees">Fees: -${monthFees.toFixed(2)}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="heatmap-cal-grid">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week'].map((wd, idx) => (
                  <div key={idx} className={`heatmap-weekday ${idx === 7 ? 'is-week-col' : ''}`}>{wd}</div>
                ))}

                {weeks.map((wk, wIdx) => (
                  <React.Fragment key={wIdx}>
                    {wk.days.map((day, dIdx) => {
                      const vals = getDayValues(day.dateStr);
                      const tone = getCellTone(vals ? vals.pnl : 0, Boolean(vals));
                      const tooltip = vals
                        ? `${day.dateStr}: ${vals.pnl >= 0 ? '+' : '-'}$${Math.abs(vals.pnl).toFixed(2)}${vals.fees > 0 ? ` | Fees: -$${vals.fees.toFixed(2)}` : ''} (${vals.trades} trades)`
                        : '';

                      return (
                        <div
                          key={`${wIdx}-${dIdx}`}
                          title={tooltip}
                          className={`heatmap-day-cell ${day.dayNum === null ? 'is-empty' : ''} ${vals ? 'has-trades' : ''}`}
                          style={day.dayNum !== null ? {
                            backgroundColor: tone.bg,
                            borderColor: tone.border,
                            color: tone.text
                          } : undefined}
                          onClick={() => {
                            if (day.dateStr && dailyStatsMap[day.dateStr]) {
                              onSelectDate(day.dateStr);
                            }
                          }}
                        >
                          {day.dayNum !== null && (
                            <>
                              <span className="heatmap-day-num">{day.dayNum}</span>
                              {vals && (
                                <span className="heatmap-day-pnl" style={{ color: tone.text }}>
                                  {fmtCompactUsd(vals.pnl)}
                                </span>
                              )}
                              {vals && vals.fees > 0 && (
                                <span className="heatmap-day-fee" style={{ color: tone.sub }}>
                                  -${vals.fees.toFixed(2)}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}

                    <div className={`heatmap-week-cell ${wk.hasWeekTrades ? (wk.weekPnl >= 0 ? 'is-pos' : 'is-neg') : ''}`}>
                      {wk.hasWeekTrades ? (
                        <>
                          <span className="heatmap-week-pnl">{fmtCompactUsd(wk.weekPnl)}</span>
                          {wk.weekFees > 0 && (
                            <span className="heatmap-week-fee">-${wk.weekFees.toFixed(2)}</span>
                          )}
                        </>
                      ) : (
                        <span className="heatmap-week-dash">—</span>
                      )}
                    </div>
                  </React.Fragment>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
