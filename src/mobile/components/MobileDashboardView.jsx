import React from 'react';
import { Line, Bar } from 'react-chartjs-2';
import {
  Percent,
  Award,
  Calendar,
  TrendingUp,
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { smoothEquityChartOptions, getEquityGradient } from '../../utils/chartConfig';

export function MobileDashboardView({
  dailyStatsMap = {},
  dashboardMonthFilter = 'ALL',
  setDashboardMonthFilter,
  availableMonths = [],
  handlePrevMonth,
  handleNextMonth,
  filteredDashboardAnalytics,
  settings = {},
  onSelectDate,
  onNavigateToSession,
  onNavigateToCalendar
}) {
  const f = filteredDashboardAnalytics || {};
  const curve = f.equityCurve || [];

  const totalNetPnl = f.finalNetPnl ?? f.totalPnl ?? 0;
  const totalGrossPnl = f.grossPnl ?? totalNetPnl;
  const totalTrades = f.totalTrades ?? 0;
  const winRate = f.winRate ?? 0;
  const profitFactor = f.profitFactor ?? 0;
  const greenDays = f.greenDaysCount ?? 0;
  const redDays = f.redDaysCount ?? 0;

  let bestDay = null;
  let worstDay = null;
  curve.forEach(c => {
    const val = c.dayPnl ?? 0;
    if (!bestDay || val > bestDay.val) bestDay = { date: c.date, val };
    if (!worstDay || val < worstDay.val) worstDay = { date: c.date, val };
  });

  const isGreen = totalNetPnl >= 0;

  const equityChartData = {
    labels: curve.map(c => c.date.slice(5)),
    datasets: [
      {
        data: curve.map(c => c.cumulativePnl),
        borderColor: isGreen ? '#059669' : '#e11d48',
        backgroundColor: (context) => getEquityGradient(context),
        borderWidth: 2.5,
        pointRadius: curve.length > 20 ? 0 : 3,
        pointBackgroundColor: isGreen ? '#059669' : '#e11d48',
        tension: 0.25,
        fill: true
      }
    ]
  };

  const recentBarSlice = curve.slice(-14);
  const dailyBarData = {
    labels: recentBarSlice.map(c => c.date.slice(5)),
    datasets: [
      {
        label: 'Daily Net P&L ($)',
        data: recentBarSlice.map(c => Number((c.dayPnl || 0).toFixed(2))),
        backgroundColor: recentBarSlice.map(c => ((c.dayPnl || 0) >= 0 ? '#059669' : '#e11d48')),
        borderRadius: 4
      }
    ]
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#64748b' } },
      y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 }, color: '#64748b' } }
    }
  };

  return (
    <div className="mobile-view-container">
      {/* MONTH FILTER BAR */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        padding: '0.45rem 0.65rem',
        borderRadius: '0.9rem',
        border: '1px solid #e2e8f0',
        gap: '6px'
      }}>
        <button
          type="button"
          className="mobile-pill-btn"
          onClick={handlePrevMonth}
          disabled={availableMonths.length === 0}
          style={{ padding: '0.3rem 0.55rem' }}
        >
          <ChevronLeft size={15} />
        </button>

        <select
          value={dashboardMonthFilter}
          onChange={(e) => setDashboardMonthFilter?.(e.target.value)}
          className="mobile-select"
          style={{ border: 'none', background: 'transparent', fontWeight: 800, textAlign: 'center', padding: '0.2rem' }}
        >
          <option value="ALL">All Time ({Object.keys(dailyStatsMap).length} days)</option>
          {availableMonths.map(m => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <button
          type="button"
          className="mobile-pill-btn"
          onClick={handleNextMonth}
          disabled={availableMonths.length === 0}
          style={{ padding: '0.3rem 0.55rem' }}
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {/* HERO P&L CARD */}
      <div className={`mobile-hero-card ${isGreen ? 'profit' : 'loss'}`}>
        <div className="mobile-hero-top">
          <span className="mobile-hero-tag">
            {dashboardMonthFilter === 'ALL' ? 'ACCOUNT OVERVIEW' : dashboardMonthFilter}
          </span>
          <span style={{ fontSize: '0.76rem', fontWeight: 700, opacity: 0.9 }}>
            {greenDays}W / {redDays}L Days
          </span>
        </div>

        <div className="mobile-hero-pnl-group">
          <span className="mobile-hero-label">
            {settings?.enableFees ? 'Realized Net P&L' : 'Realized Gross P&L'}
          </span>
          <div className="mobile-hero-value">
            {totalNetPnl >= 0
              ? `+$${totalNetPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : `-$${Math.abs(totalNetPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </div>
        </div>

        <div className="mobile-hero-footer">
          <span>Gross: <strong>${totalGrossPnl.toFixed(2)}</strong></span>
          <span>Trades: <strong>{totalTrades.toLocaleString()}</strong></span>
        </div>
      </div>

      {/* 4 CORE METRICS */}
      <div className="mobile-metrics-grid">
        <div className="mobile-metric-card">
          <div className="mobile-metric-header">
            <span>Win Rate</span>
            <Percent size={14} color="#059669" />
          </div>
          <div className="mobile-metric-val" style={{ color: Number(winRate) >= 50 ? '#059669' : '#e11d48' }}>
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
            <span>Best Day</span>
            <TrendingUp size={14} color="#059669" />
          </div>
          <div className="mobile-metric-val" style={{ fontSize: '1.05rem', color: '#059669' }}>
            {bestDay ? `+$${bestDay.val.toFixed(2)}` : '$0.00'}
          </div>
        </div>

        <div className="mobile-metric-card">
          <div className="mobile-metric-header">
            <span>Worst Day</span>
            <Activity size={14} color="#e11d48" />
          </div>
          <div className="mobile-metric-val" style={{ fontSize: '1.05rem', color: '#e11d48' }}>
            {worstDay && worstDay.val < 0 ? `-$${Math.abs(worstDay.val).toFixed(2)}` : '$0.00'}
          </div>
        </div>
      </div>

      {/* DAILY P&L BAR CHART */}
      {recentBarSlice.length > 0 && (
        <div className="mobile-chart-card">
          <div className="mobile-chart-header">
            <span>Daily P&amp;L</span>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
              Last {recentBarSlice.length} sessions
            </span>
          </div>
          <div className="mobile-chart-canvas" style={{ height: '140px' }}>
            <Bar data={dailyBarData} options={barOptions} />
          </div>
        </div>
      )}

      {/* CUMULATIVE EQUITY CURVE */}
      {curve.length > 0 && (
        <div className="mobile-chart-card">
          <div className="mobile-chart-header">
            <span>Portfolio Equity</span>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: isGreen ? '#059669' : '#e11d48' }}>
              {curve.length} Sessions
            </span>
          </div>
          <div className="mobile-chart-canvas" style={{ height: '155px' }}>
            <Line data={equityChartData} options={smoothEquityChartOptions} />
          </div>
        </div>
      )}

      {/* RECENT SESSIONS (Top 4) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Recent Sessions
        </div>
        <div className="mobile-stock-list">
          {curve.slice().reverse().slice(0, 4).map((item) => {
            const stats = dailyStatsMap[item.date];
            const pnl = item.dayPnl ?? 0;
            const trades = stats?.totalOrders ?? stats?.tradesCount ?? 0;
            const dayGreen = pnl >= 0;

            return (
              <div
                key={item.date}
                className="mobile-stock-row"
                onClick={() => {
                  onSelectDate(item.date);
                  onNavigateToSession();
                }}
              >
                <div>
                  <div className="mobile-stock-sym">{item.date}</div>
                  <div className="mobile-stock-shares">{trades} trades</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div className="mobile-stock-pnl" style={{ color: dayGreen ? '#059669' : '#e11d48' }}>
                    {dayGreen ? `+$${pnl.toFixed(2)}` : `-$${Math.abs(pnl).toFixed(2)}`}
                  </div>
                  <ArrowRight size={14} color="var(--text-muted)" />
                </div>
              </div>
            );
          })}
        </div>

        {onNavigateToCalendar && Object.keys(dailyStatsMap).length > 0 && (
          <button
            onClick={onNavigateToCalendar}
            className="mobile-btn-secondary"
            style={{ width: '100%', padding: '0.68rem', color: '#064e3b' }}
            type="button"
          >
            <Calendar size={15} />
            <span>Open Calendar</span>
          </button>
        )}
      </div>
    </div>
  );
}
