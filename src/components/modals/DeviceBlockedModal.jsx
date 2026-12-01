import React from 'react';
import { ShieldOff } from 'lucide-react';

export function DeviceBlockedModal({ blockStatus }) {
  if (!blockStatus || !blockStatus.isBlocked) return null;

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
              padding: '0.6rem 0.85rem',
              fontSize: '0.76rem',
              color: '#64748b',
              fontFamily: 'monospace',
              wordBreak: 'break-all'
            }}
          >
            Device ID: {blockStatus.workstationId}
          </div>
        )}
      </div>
    </div>
  );
}
