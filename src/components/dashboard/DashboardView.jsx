import React, { useState } from 'react';
import { Line, Bar } from 'react-chartjs-2';
import { getTimezoneDisplayTitle } from '../../services/timeService';
import { getDailyPnlBarChartOptions } from '../../utils/chartConfig';
import { FeeBreakdownCard } from '../common/FeeBreakdownCard';
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Percent,
  FileText,
  Clock,
  Zap,
  Scale,
  DollarSign,
  Layers,
  Award,
  AlertTriangle,
  TrendingUp
} from 'lucide-react';

export function DashboardView({
  dashboardMonthFilter,
  setDashboardMonthFilter,
  availableMonths,
  handlePrevMonth,
  handleNextMonth,
  filteredDashboardAnalytics,
  hourlyAnalytics,
  settings = {},
  timezone = 'US_EASTERN',
  smoothEquityChartOptions
}) {
  const [barRange, setBarRange] = useState('recent'); // 'recent' (last 30) | 'all'

  const formatHoldTime = (secs) => {
    if (!secs || secs < 0) return '0s';
    if (secs < 60) return `${Math.round(secs)}s`;
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m}m ${s}s`;
  };

  const fullCurve = filteredDashboardAnalytics?.equityCurve || [];
  const barSeries = React.useMemo(() => {
    if (barRange === 'recent' && fullCurve.length > 30) {
      return fullCurve.slice(-30);
    }
    return fullCurve;
  }, [fullCurve, barRange]);

  const cumulativeEquityChartData = React.useMemo(() => {
    if (!fullCurve || fullCurve.length === 0) return null;
    return {
      labels: fullCurve.map(c => c.date),
      datasets: [
        {
          label: 'Accumulated Equity ($)',
          data: fullCurve.map(c => c.cumulativePnl),
          borderColor: filteredDashboardAnalytics.totalPnl >= 0 ? '#10b981' : '#f43f5e',
          backgroundColor: filteredDashboardAnalytics.totalPnl >= 0 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(244, 63, 94, 0.08)',
          fill: true,
          pointRadius: fullCurve.length > 30 ? 0 : 3,
          pointHoverRadius: 6
        }
      ]
    };
  }, [fullCurve, filteredDashboardAnalytics?.totalPnl]);

  const dailyPnlBarData = React.useMemo(() => {
    if (!barSeries || barSeries.length === 0) return null;
    return {
      labels: barSeries.map(c => c.date.slice(5)),
      datasets: [
        {
          label: 'Daily P&L ($)',
          data: barSeries.map(c => c.dayPnl),
          backgroundColor: barSeries.map(c => (c.dayPnl >= 0 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(244, 63, 94, 0.85)')),
          hoverBackgroundColor: barSeries.map(c => (c.dayPnl >= 0 ? '#059669' : '#e11d48')),
          borderRadius: 4,
          maxBarThickness: 28
        }
      ]
    };
  }, [barSeries]);

  const dailyBarOptions = React.useMemo(() => {
    return getDailyPnlBarChartOptions(barSeries, Boolean(settings?.enableFees));
  }, [barSeries, settings?.enableFees]);

  return (
    <div>
      {/* Top Month Time Horizon Bar */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>Time Horizon:</span>
          
          <div className="month-nav-bar">
            <button className="month-nav-btn" onClick={handlePrevMonth} title="Previous Month">
              <ChevronLeft size={18} />
            </button>
            
            <select
              value={dashboardMonthFilter}
              onChange={(e) => setDashboardMonthFilter(e.target.value)}
              className="form-select"
              style={{ border: 'none', background: 'transparent', padding: '0.35rem 0.5rem', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer' }}
            >
              <option value="ALL">All Time (Entire History)</option>
              {availableMonths.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            <button className="month-nav-btn" onClick={handleNextMonth} title="Next Month">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {dashboardMonthFilter !== 'ALL' && (
          <button className="btn btn-secondary" style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }} onClick={() => setDashboardMonthFilter('ALL')}>
            Reset to All Time
          </button>
        )}
      </div>

      <div className="grid-cards">
        {/* Card 1: Net P&L Hero Card */}
        <div className="card card-hero">
          <div className="card-top">
            <span className="card-title">
              {(settings?.enableFees || settings?.enableMonthlyPlatformFee) ? 'Accumulated Net P&L' : 'Accumulated Realized P&L'}
            </span>
            <button className="card-icon-btn"><ArrowUpRight size={16} /></button>
          </div>
          <div className="card-value">
            {(filteredDashboardAnalytics.totalPnl || 0) >= 0 ? '+' : ''}${((filteredDashboardAnalytics.totalPnl || 0)).toFixed(2)}
          </div>
          <span className="card-footer-tag tag-profit" style={{ fontSize: '0.74rem' }}>
            {(settings?.enableFees || settings?.enableMonthlyPlatformFee) ? (
              <span>
                Gross: ${(filteredDashboardAnalytics.grossPnl || 0).toFixed(2)}
                {settings?.enableFees && ` • Brokerage: -$${(filteredDashboardAnalytics.totalExecutionFees || 0).toFixed(2)}`}
                {settings?.enableMonthlyPlatformFee && (filteredDashboardAnalytics.totalPlatformFees || 0) > 0 && ` • Platform (${filteredDashboardAnalytics.billedMonthsCount || 1}mo): -$${(filteredDashboardAnalytics.totalPlatformFees || 0).toFixed(2)}`}
              </span>
            ) : 'Realized Total Return'}
          </span>
        </div>

        {/* Card 2: Win Rate % */}
        <div className="card">
          <div className="card-top">
            <span className="card-title">Overall Win Rate</span>
            <button className="card-icon-btn card-icon-win"><Percent size={16} /></button>
          </div>
          <div className="card-value" style={{ color: 'var(--hero-green)' }}>
            {(filteredDashboardAnalytics.winRate || 0).toFixed(2)}%
          </div>
          <span className="card-footer-tag">
            Profit Factor: <strong style={{ marginLeft: '4px', color: 'var(--hero-green)' }}>{(filteredDashboardAnalytics.profitFactor || 0).toFixed(2)}</strong>
          </span>
        </div>

        {/* Card 3: Total Trades Closed */}
        <div className="card">
          <div className="card-top">
            <span className="card-title">Total Trades Closed</span>
            <button className="card-icon-btn card-icon-trades"><FileText size={16} /></button>
          </div>
          <div className="card-value">{filteredDashboardAnalytics.totalTrades || 0}</div>
          <span className="card-footer-tag">
            {filteredDashboardAnalytics.roundTripShares || 0} Round-Trip Shares
          </span>
        </div>

        {/* Card 4: Avg Hold Duration */}
        <div className="card">
          <div className="card-top">
            <span className="card-title">Avg Hold Duration</span>
            <button className="card-icon-btn card-icon-clock"><Clock size={16} /></button>
          </div>
          <div className="card-value">{formatHoldTime(filteredDashboardAnalytics.avgHoldTime || 0)}</div>
          <span className="card-footer-tag">
            Average Position Hold
          </span>
        </div>
      </div>

      {/* All-Time Level 2 Scalper Performance Bar */}
      <div className="scalper-metrics-grid">
        <div className="scalper-card">
          <div className="scalper-card-title">
            <span>Long vs Short Trades</span>
            <TrendingUp size={14} color="var(--hero-green)" />
          </div>
          <div className="scalper-card-val" style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ color: 'var(--hero-green)', fontWeight: 800 }}>
              {filteredDashboardAnalytics.longTradesCount || 0} L
            </span>
            <span style={{ color: 'var(--text-light)' }}>/</span>
            <span style={{ color: 'var(--rose-text)', fontWeight: 800 }}>
              {filteredDashboardAnalytics.shortTradesCount || 0} S
            </span>
          </div>
          <div className="scalper-card-sub">
            {filteredDashboardAnalytics.longRatio || 50}% Long • {filteredDashboardAnalytics.shortRatio || 50}% Short
          </div>
        </div>

        <div className="scalper-card">
          <div className="scalper-card-title">
            <span>Win vs Loss / Share</span>
            <Scale size={14} color="#3b82f6" />
          </div>
          <div className="scalper-card-val" style={{ fontSize: '1.05rem' }}>
            <span style={{ color: 'var(--hero-green)' }}>+{(filteredDashboardAnalytics.avgCentsPerWinShare || 0).toFixed(1)}¢</span>
            <span style={{ color: 'var(--text-light)', margin: '0 4px' }}>/</span>
            <span style={{ color: 'var(--rose-text)' }}>-{(filteredDashboardAnalytics.avgCentsPerLossShare || 0).toFixed(1)}¢</span>
          </div>
          <div className="scalper-card-sub">Expectancy ratio in cents</div>
        </div>

        <div className="scalper-card">
          <div className="scalper-card-title">
            <span>Max Equity Drawdown</span>
            <DollarSign size={14} color="#f43f5e" />
          </div>
          <div className="scalper-card-val" style={{ color: (filteredDashboardAnalytics.maxDrawdown || 0) > 0 ? 'var(--rose-text)' : 'var(--hero-green)' }}>
            {(filteredDashboardAnalytics.maxDrawdown || 0) > 0 ? `-$${(filteredDashboardAnalytics.maxDrawdown || 0).toFixed(2)}` : '$0.00'}
          </div>
          <div className="scalper-card-sub">
            {filteredDashboardAnalytics.maxWinStreak > 0 ? `Max Win Streak: ${filteredDashboardAnalytics.maxWinStreak} session(s)` : 'Peak-to-trough max dip'}
          </div>
        </div>

        <div className="scalper-card">
          <div className="scalper-card-title">
            <span>Total Shares Scalped</span>
            <Layers size={14} color="#d97706" />
          </div>
          <div className="scalper-card-val">
            {(filteredDashboardAnalytics.totalShares || 0).toLocaleString()}
          </div>
          <div className="scalper-card-sub">{(filteredDashboardAnalytics.roundTripShares || 0).toLocaleString()} round-trip shares</div>
        </div>
      </div>

      {/* Paired Equity Curve + Daily Session P&L Bar Chart */}
      <div className="dashboard-charts-grid">
        <div className="card">
          <div className="card-top">
            <div>
              <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700 }}>
                {dashboardMonthFilter === 'ALL' ? 'Accumulated Equity Curve' : `Equity Growth (${dashboardMonthFilter})`}
              </span>
              <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                Timezone: {getTimezoneDisplayTitle(null, timezone)}
              </span>
            </div>
          </div>
          <div className="chart-container">
            {cumulativeEquityChartData && <Line data={cumulativeEquityChartData} options={smoothEquityChartOptions} />}
          </div>
        </div>

        <div className="card">
          <div className="card-top" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
            <div>
              <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700 }}>
                Daily Session P&amp;L
              </span>
              <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                Avg Green: <strong style={{ color: 'var(--hero-green)' }}>+${(filteredDashboardAnalytics.avgGreenDay || 0).toFixed(2)}</strong>
                {' '}• Avg Red: <strong style={{ color: 'var(--rose-text)' }}>-${(filteredDashboardAnalytics.avgRedDay || 0).toFixed(2)}</strong>
                {' '}• {filteredDashboardAnalytics.greenDaysCount || 0}W / {filteredDashboardAnalytics.redDaysCount || 0}L
              </span>
            </div>
            {fullCurve.length > 30 && (
              <div className="segmented-pill-group">
                <button
                  type="button"
                  className={`segmented-pill-btn ${barRange === 'recent' ? 'active' : ''}`}
                  onClick={() => setBarRange('recent')}
                >
                  Last 30
                </button>
                <button
                  type="button"
                  className={`segmented-pill-btn ${barRange === 'all' ? 'active' : ''}`}
                  onClick={() => setBarRange('all')}
                >
                  All ({fullCurve.length})
                </button>
              </div>
            )}
          </div>
          <div className="chart-container">
            {dailyPnlBarData && <Bar data={dailyPnlBarData} options={dailyBarOptions} />}
          </div>
        </div>
      </div>

      {/* Cost Breakdown & Fee-Drag Diagnostics */}
      <FeeBreakdownCard
        feeSummary={filteredDashboardAnalytics.feeAnalytics}
        title={dashboardMonthFilter === 'ALL' ? 'Cumulative Cost Breakdown & Fee Drag' : `Cost Breakdown & Fee Drag (${dashboardMonthFilter})`}
        scope="dashboard"
      />

      {/* Intraday Time-of-Day Performance Breakdown */}
      {hourlyAnalytics && hourlyAnalytics.length > 0 && (
        <div className="card">
          <div className="card-top">
            <div>
              <span className="card-title" style={{ fontSize: '1rem', color: 'var(--text-main)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="var(--hero-green)" /> Time-of-Day Hourly Performance (Golden Hour Finder)
              </span>
              <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                Analyze intraday trading hours to discover your highest win rate & profit windows across 30-minute market time slots
              </span>
            </div>
          </div>

          {/* Aggregate Golden Window & Danger Window Banners */}
          {(() => {
            const sortedByPnl = [...hourlyAnalytics].sort((a, b) => {
              const aPnl = (settings?.enableFees ? (a.netPnl ?? a.pnl) : a.pnl) || 0;
              const bPnl = (settings?.enableFees ? (b.netPnl ?? b.pnl) : b.pnl) || 0;
              return bPnl - aPnl;
            });
            const bestSlot = sortedByPnl.find(s => ((settings?.enableFees ? (s.netPnl ?? s.pnl) : s.pnl) || 0) > 0);
            const worstSlot = [...sortedByPnl].reverse().find(s => ((settings?.enableFees ? (s.netPnl ?? s.pnl) : s.pnl) || 0) < 0);

            if (!bestSlot && !worstSlot) return null;

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                {bestSlot && (
                  <div className="window-badge-golden">
                    <Award size={28} />
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Golden Window (Peak Edge)
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                        {bestSlot.hourLabel || bestSlot.slotKey} — +${((settings?.enableFees ? (bestSlot.netPnl ?? bestSlot.pnl) : bestSlot.pnl) || 0).toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                        {bestSlot.tradesCount || 0} trades • {(bestSlot.winRate || 0).toFixed(0)}% win rate
                      </div>
                    </div>
                  </div>
                )}

                {worstSlot && (
                  <div className="window-badge-danger">
                    <AlertTriangle size={28} />
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Danger Window (Chop / Loss Zone)
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                        {worstSlot.hourLabel || worstSlot.slotKey} — -${Math.abs((settings?.enableFees ? (worstSlot.netPnl ?? worstSlot.pnl) : worstSlot.pnl) || 0).toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                        {worstSlot.tradesCount || 0} trades • {(worstSlot.winRate || 0).toFixed(0)}% win rate
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="hourly-grid">
            {(() => {
              const pnlList = hourlyAnalytics.map(h => (settings?.enableFees ? (h.netPnl ?? h.pnl) : h.pnl) || 0);
              const maxHourPnl = pnlList.length > 0 ? Math.max(...pnlList) : 0;
              return hourlyAnalytics.map(h => {
                const pnlVal = (settings?.enableFees ? (h.netPnl ?? h.pnl) : h.pnl) || 0;
                const isBest = pnlVal > 0 && pnlVal === maxHourPnl;
                return (
                  <div key={h.slotKey} className={`hourly-card ${isBest ? 'best-hour' : ''}`}>
                    <div className="hourly-card-time">{h.hourLabel}</div>
                    <div className="hourly-card-pnl" style={{ color: pnlVal >= 0 ? 'var(--hero-green)' : 'var(--rose-text)' }}>
                      {pnlVal >= 0 ? '+' : ''}${pnlVal.toFixed(2)}
                    </div>
                    <div className="hourly-card-meta">
                      {h.tradesCount || 0} Trades • {(h.winRate || 0).toFixed(0)}% Win
                    </div>
                    {isBest && (
                      <span className="badge badge-darkpool" style={{ marginTop: '0.4rem', backgroundColor: '#d1fae5', color: '#065f46', fontSize: '0.68rem' }}>
                        🌟 Golden Hour
                      </span>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
