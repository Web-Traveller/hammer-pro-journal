import React, { useState, useEffect } from 'react';
import { ShieldOff, RefreshCw, Copy, Check } from 'lucide-react';

const MAX_RECHECK_ATTEMPTS = 5;
const RECHECK_COOLDOWN_SECS = 15;

export function DeviceBlockedModal({ blockStatus, isRechecking = false, onRecheck }) {
  const isBlocked = Boolean(blockStatus && blockStatus.isBlocked);
  const [attempts, setAttempts] = useState(0);
  const [cooldownSecs, setCooldownSecs] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isBlocked || typeof document === 'undefined') return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isBlocked]);

  useEffect(() => {
    if (cooldownSecs <= 0) return undefined;
    const timer = setTimeout(() => setCooldownSecs(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldownSecs]);

  if (!isBlocked) return null;

  const limitReached = attempts >= MAX_RECHECK_ATTEMPTS;
  const canRecheck = !isRechecking && !limitReached && cooldownSecs === 0 && typeof onRecheck === 'function';

  const handleRecheckClick = async () => {
    if (!canRecheck) return;
    setAttempts(a => a + 1);
    setCooldownSecs(RECHECK_COOLDOWN_SECS);
    await onRecheck();
  };

  const handleCopyId = () => {
    if (!blockStatus.workstationId) return;
    try {
      navigator.clipboard.writeText(blockStatus.workstationId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) { }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        zIndex: 100000,
        pointerEvents: 'auto',
        overscrollBehavior: 'contain',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif"
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: '#ffffff',
          borderRadius: '1.5rem',
          padding: '2rem 1.75rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '1rem',
          border: '1px solid #fecdd3'
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: '#fee2e2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#dc2626'
          }}
        >
          <ShieldOff size={32} />
        </div>

        <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
          Workstation Access Restricted
        </h2>

        <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.5 }}>
          {blockStatus.reason || 'Access to Hammer Pro Journal on this device has been disabled by your administrator.'}
        </p>

        {blockStatus.workstationId && (
          <div
            style={{
              width: '100%',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '0.65rem',
              padding: '0.65rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem'
            }}
          >
            <div style={{ textAlign: 'left', overflow: 'hidden' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                Machine / Device ID (Share with Admin)
              </div>
              <div style={{ fontSize: '0.76rem', color: '#0f172a', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {blockStatus.workstationId}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyId}
              className="btn btn-secondary"
              style={{ fontSize: '0.74rem', padding: '0.35rem 0.65rem', flexShrink: 0 }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}

        {onRecheck && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.25rem' }}>
            <button
              type="button"
              className="btn"
              onClick={handleRecheckClick}
              disabled={!canRecheck}
              style={{
                width: '100%',
                justifyContent: 'center',
                opacity: canRecheck ? 1 : 0.55,
                cursor: canRecheck ? 'pointer' : 'not-allowed'
              }}
            >
              <RefreshCw size={15} className={isRechecking ? 'spin-animation' : ''} />
              {isRechecking
                ? 'Checking access...'
                : limitReached
                  ? 'Recheck limit reached'
                  : cooldownSecs > 0
                    ? `Recheck in ${cooldownSecs}s`
                    : `Recheck Access (${MAX_RECHECK_ATTEMPTS - attempts} left)`}
            </button>
            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
              {limitReached
                ? 'Please contact your administrator with your Machine ID or restart the app.'
                : 'Share your Machine ID with your administrator if you need access restored.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
