import React from 'react';
import { RefreshCw, Zap, Clock, User, Settings } from 'lucide-react';
import { getTimezoneBadge } from '../../services/timeService';

export function MobileHeader({
  timezone,
  onTimezoneChange,
  userProfile,
  onOpenProfile,
  syncState = {},
  onSyncNow,
  activeAccount,
  onOpenAccountsModal
}) {
  const isSyncing = syncState.status === 'syncing';
  const isSynced = syncState.status === 'synced';

  return (
    <header className="mobile-top-bar">
      <div className="mobile-logo-group">
        <Zap size={18} color="#064e3b" />
        <span className="mobile-logo-title">Hammer Pro</span>
      </div>

      <div className="mobile-top-actions">
        {onOpenAccountsModal && (
          <button
            className="mobile-pill-btn"
            onClick={onOpenAccountsModal}
            type="button"
            title="Switch Trading Account"
          >
            <div
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: activeAccount?.color || '#10b981',
                flexShrink: 0
              }}
            />
            <span style={{ maxWidth: '58px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>
              {activeAccount?.name || 'Main'}
            </span>
          </button>
        )}

        <button
          className="mobile-pill-btn"
          onClick={onSyncNow}
          disabled={isSyncing}
          title="Sync cloud trades"
          type="button"
        >
          <RefreshCw
            size={12}
            className={isSyncing ? 'anim-spin' : ''}
            color={isSynced ? '#059669' : isSyncing ? '#d97706' : '#6b7280'}
          />
          <span style={{ color: isSynced ? '#059669' : isSyncing ? '#d97706' : '#374151' }}>
            {isSyncing ? 'Sync...' : isSynced ? 'Synced' : 'Sync'}
          </span>
        </button>

        <button
          className="mobile-pill-btn"
          onClick={() => onTimezoneChange(timezone === 'US_EASTERN' ? 'INDIA_IST' : 'US_EASTERN')}
          type="button"
          title="Toggle timezone"
        >
          <Clock size={12} />
          <span>{getTimezoneBadge(null, timezone)}</span>
        </button>

        <button
          className="mobile-avatar-btn"
          onClick={onOpenProfile}
          type="button"
          title="Settings & Account"
          aria-label="Open Settings"
        >
          {userProfile?.avatarUrl ? (
            <img src={userProfile.avatarUrl} alt={userProfile.name || 'User'} />
          ) : (
            <Settings size={15} color="#064e3b" />
          )}
        </button>
      </div>
    </header>
  );
}
