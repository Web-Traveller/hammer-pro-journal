import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Clock,
  User,
  ShieldCheck,
  DollarSign,
  LogOut,
  Wallet,
  AlertTriangle,
  Save,
  Key,
  Copy,
  Check
} from 'lucide-react';
import { signOutUser } from '../../services/authService';
import { APP_FULL_NAME } from '../../version';

export function MobileSettingsSheet({
  isOpen,
  onClose,
  userProfile,
  onOpenAuthModal,
  onSyncNow,
  syncState = {},
  timezone,
  onTimezoneChange,
  settings = {},
  onSaveSettings,
  accounts = [],
  activeAccountId = 'default',
  onSwitchAccount,
  onOpenAccountsModal,
  licenseCheck,
  onOpenLicenseModal,
  workstationId = ''
}) {
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [feePerShareDraft, setFeePerShareDraft] = useState(String(settings.feePerShare ?? 0.04));
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setFeePerShareDraft(String(settings.feePerShare ?? 0.04));
  }, [settings.feePerShare]);

  if (!isOpen) return null;

  const isSyncing = syncState.status === 'syncing';
  const isSynced = syncState.status === 'synced';
  const feeMode = settings.feeMode || 'auto';
  const isPro = licenseCheck?.status === 'active' && licenseCheck?.features?.allow_cloud_sync;

  const parsedFeeDraft = parseFloat(feePerShareDraft);
  const isFeeDirty = feePerShareDraft.trim() === ''
    ? (settings.feePerShare ?? 0.04) !== 0
    : (!isNaN(parsedFeeDraft) && parsedFeeDraft !== Number(settings.feePerShare ?? 0.04));

  const handleSaveFeePerShare = () => {
    const val = parseFloat(feePerShareDraft);
    const cleanVal = isNaN(val) || val < 0 ? 0 : val;
    setFeePerShareDraft(String(cleanVal));
    onSaveSettings({ ...settings, feeMode: 'manual', feePerShare: cleanVal });
  };

  const handleClose = () => {
    setShowLogoutConfirm(false);
    onClose();
  };

  const handleCopyId = () => {
    if (!workstationId) return;
    navigator.clipboard.writeText(workstationId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(5px)',
        zIndex: 500,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center'
      }}
      onClick={handleClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          backgroundColor: '#ffffff',
          borderTopLeftRadius: '1.35rem',
          borderTopRightRadius: '1.35rem',
          padding: '1.35rem 1.15rem 2rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
          boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.15)',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxSizing: 'border-box'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
              Settings &amp; Preferences
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
              {APP_FULL_NAME} · Read-only mobile client
            </div>
          </div>
          <button
            onClick={handleClose}
            style={{
              background: '#f1f5f9',
              border: 'none',
              color: '#64748b',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            type="button"
            aria-label="Close Settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* TRADER ACCOUNT CARD */}
        <div
          style={{
            background: 'linear-gradient(135deg, #064e3b 0%, #065f46 100%)',
            borderRadius: '1rem',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            color: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
              <img
                src={userProfile?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg?seed=trader'}
                alt="Avatar"
                style={{ width: '40px', height: '40px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.45)', background: '#ffffff', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.94rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userProfile?.name || 'Local Trader'}</span>
                  {userProfile && <ShieldCheck size={15} color="#34d399" />}
                </div>
                <div style={{ fontSize: '0.72rem', opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {userProfile?.email || 'Offline Mode'}
                </div>
              </div>
            </div>

            {userProfile ? (
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: '0.6rem',
                  color: '#ffffff',
                  padding: '0.38rem 0.65rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <LogOut size={13} /> Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onOpenAuthModal) {
                    handleClose();
                    onOpenAuthModal();
                  }
                }}
                style={{
                  background: '#ffffff',
                  border: 'none',
                  borderRadius: '0.6rem',
                  color: '#064e3b',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <User size={13} /> Sign In
              </button>
            )}
          </div>

          {showLogoutConfirm && (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '0.75rem',
                padding: '0.8rem',
                color: '#0f172a',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
                border: '1.5px solid #fecdd3'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#e11d48', fontSize: '0.84rem', fontWeight: 800 }}>
                <AlertTriangle size={15} />
                <span>Confirm Sign Out?</span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="mobile-btn-secondary"
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOutUser();
                    setShowLogoutConfirm(false);
                    handleClose();
                  }}
                  style={{
                    flex: 1,
                    padding: '0.5rem',
                    borderRadius: '0.6rem',
                    border: 'none',
                    backgroundColor: '#e11d48',
                    color: '#ffffff',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px'
                  }}
                >
                  <LogOut size={13} /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>

        {/* CLOUD SYNC BUTTON */}
        <button
          onClick={onSyncNow}
          disabled={isSyncing}
          style={{
            background: isSynced ? '#059669' : '#064e3b',
            border: 'none',
            borderRadius: '0.8rem',
            color: '#ffffff',
            padding: '0.8rem',
            fontWeight: 800,
            fontSize: '0.88rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.55rem',
            cursor: 'pointer'
          }}
          type="button"
        >
          <RefreshCw size={16} className={isSyncing ? 'anim-spin' : ''} />
          {isSyncing ? 'Syncing Cloud Trades...' : 'Sync Cloud Trades Now'}
        </button>

        {/* TRADING ACCOUNTS */}
        {accounts && accounts.length > 0 && (
          <div className="mobile-card" style={{ background: '#f8fafc', gap: '0.55rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Wallet size={15} color="#64748b" />
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>Trading Account</span>
              </div>
              {onOpenAccountsModal && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenAccountsModal();
                  }}
                  style={{ background: 'none', border: 'none', color: '#059669', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Switch
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {accounts.map(acc => {
                const isActive = acc.id === activeAccountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSwitchAccount && onSwitchAccount(acc.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      border: isActive ? '1.5px solid #064e3b' : '1px solid #cbd5e1',
                      backgroundColor: isActive ? '#ecfdf5' : '#ffffff',
                      color: isActive ? '#064e3b' : '#334155',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: acc.color || '#10b981' }} />
                    <span>{acc.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TIMEZONE */}
        <div className="mobile-card" style={{ background: '#f8fafc' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={16} color="#64748b" />
              <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>Timezone</span>
            </div>
            <button
              onClick={() => onTimezoneChange(timezone === 'US_EASTERN' ? 'INDIA_IST' : 'US_EASTERN')}
              className="mobile-pill-btn"
              type="button"
            >
              {timezone === 'US_EASTERN' ? 'US Eastern (ET)' : 'India (IST)'}
            </button>
          </div>
        </div>

        {/* BROKER FEES (AUTO / MANUAL) */}
        {onSaveSettings && (
          <div className="mobile-card" style={{ background: '#f8fafc', gap: '0.7rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <DollarSign size={16} color="#64748b" />
                <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>Deduct Trading Fees</span>
              </div>
              <button
                onClick={() => onSaveSettings({ ...settings, enableFees: !settings?.enableFees })}
                className="mobile-pill-btn"
                style={{
                  backgroundColor: settings?.enableFees ? '#d1fae5' : '#ffffff',
                  color: settings?.enableFees ? '#065f46' : '#0f172a'
                }}
                type="button"
              >
                {settings?.enableFees ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            {settings?.enableFees && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.6rem' }}>
                <div className="mobile-seg-bar">
                  <button
                    type="button"
                    className={`mobile-seg-btn ${feeMode === 'auto' ? 'active' : ''}`}
                    onClick={() => onSaveSettings({ ...settings, feeMode: 'auto' })}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    className={`mobile-seg-btn ${feeMode === 'manual' ? 'active' : ''}`}
                    onClick={() => onSaveSettings({ ...settings, feeMode: 'manual' })}
                  >
                    Manual
                  </button>
                </div>

                {feeMode === 'auto' ? (
                  <div style={{ fontSize: '0.74rem', color: '#64748b', lineHeight: 1.45 }}>
                    Automatically deducts estimated trading and clearing fees from your sessions.
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Rate / RT Share ($)</div>
                      <div style={{ fontSize: '0.68rem', color: '#64748b' }}>Flat rate per round-trip share</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={feePerShareDraft}
                        onChange={(e) => setFeePerShareDraft(e.target.value)}
                        className="mobile-input"
                        style={{ width: '82px', padding: '0.38rem 0.5rem', textAlign: 'right', fontWeight: 700 }}
                      />
                      <button
                        type="button"
                        onClick={handleSaveFeePerShare}
                        className="mobile-pill-btn"
                        style={{ backgroundColor: '#064e3b', color: '#ffffff', borderColor: '#064e3b', padding: '0.42rem 0.65rem' }}
                      >
                        <Save size={12} /> {isFeeDirty ? 'Save' : 'Saved'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* LICENSE & DEVICE ID */}
        <div className="mobile-card" style={{ background: '#f8fafc', gap: '0.6rem' }}>
          {onOpenLicenseModal && (
            <button
              type="button"
              className="mobile-btn-secondary"
              onClick={() => {
                handleClose();
                onOpenLicenseModal();
              }}
              style={{ justifyContent: 'space-between' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Key size={14} color="#064e3b" /> License Status
              </span>
              <span style={{ color: isPro ? '#059669' : '#64748b' }}>
                {isPro ? 'Active' : (licenseCheck?.status || 'Manage')}
              </span>
            </button>
          )}

          {workstationId && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b' }}>
              <span>Device ID: <code style={{ color: '#0f172a' }}>{workstationId.slice(0, 14)}...</code></span>
              <button type="button" onClick={handleCopyId} className="mobile-pill-btn" style={{ padding: '0.2rem 0.5rem' }}>
                {copiedId ? <Check size={11} color="#059669" /> : <Copy size={11} />}
                <span>{copiedId ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
