import React from 'react';
import { Activity, Zap } from 'lucide-react';

export function MobileAnalyticsView({ globalECNAnalytics = {} }) {
  const ecn = {
    totalVolume: globalECNAnalytics?.totalVolume || 0,
    litVolume: globalECNAnalytics?.litVolume || 0,
    darkpoolVolume: globalECNAnalytics?.darkpoolVolume || 0,
    litPct: globalECNAnalytics?.litPct || 0,
    darkpoolPct: globalECNAnalytics?.darkpoolPct || 0,
    routeStats: globalECNAnalytics?.routeStats || []
  };

  return (
    <div className="mobile-view-container">
      <div className="mobile-metrics-grid">
        <div className="mobile-metric-card">
          <div className="mobile-metric-header">
            <span>ECN Volume</span>
            <Activity size={14} color="#059669" />
          </div>
          <div className="mobile-metric-val" style={{ fontSize: '1.05rem', color: '#059669' }}>
            {ecn.litVolume.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
            {ecn.litPct.toFixed(1)}% of fills
          </div>
        </div>

        <div className="mobile-metric-card">
          <div className="mobile-metric-header">
            <span>Darkpool Volume</span>
            <Zap size={14} color="#7e22ce" />
          </div>
          <div className="mobile-metric-val" style={{ fontSize: '1.05rem', color: '#7e22ce' }}>
            {ecn.darkpoolVolume.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
            {ecn.darkpoolPct.toFixed(1)}% of fills
          </div>
        </div>
      </div>

      <div className="mobile-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
            Venue Overview
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
            {ecn.totalVolume.toLocaleString()} shares
          </span>
        </div>

        {ecn.routeStats.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'center', padding: '1rem 0' }}>
            No route telemetry available yet. Sync cloud sessions to view venue overview.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {ecn.routeStats.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                  <span style={{ fontWeight: 800, color: item.isDarkpool ? '#7e22ce' : '#064e3b' }}>
                    {item.route} <span style={{ fontWeight: 600, color: '#64748b' }}>({item.typeLabel})</span>
                  </span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>
                    {(item.volume || 0).toLocaleString()} sh ({(item.pctVolume || 0).toFixed(1)}%)
                  </span>
                </div>
                <div style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, item.pctVolume || 0)}%`,
                      backgroundColor: item.isDarkpool ? '#7e22ce' : '#059669'
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
