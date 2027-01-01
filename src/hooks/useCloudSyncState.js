import { useState, useEffect, useRef, useCallback } from 'react';
import { getDeletedSessionsTombstones, saveSummariesToStorage } from '../services/storageService';
import {
  getActiveUserProfile,
  subscribeSyncStatus,
  executeTwoTierSync,
  refreshUserProfile
} from '../services/authService';

/**
 * Manages user profile, two-tier cloud sync, per-account debounced push queue,
 * 1-minute background safety flush, and window-focus entitlement refresh.
 */
export function useCloudSyncState({
  activeAccountId,
  activeAccountIdRef,
  logsRef,
  setLogs,
  summariesRef,
  setSummaries,
  dailyStatsMap,
  dailyStatsMapRef,
  setSessionDate,
  userLockedSessionDateRef,
  importHandlersRef
}) {
  const [userProfile, setUserProfile] = useState(getActiveUserProfile());
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [syncState, setSyncState] = useState({
    status: userProfile ? 'synced' : 'local_only',
    message: ''
  });
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);

  // Per-account pending sync map so edits in Account A sync under Account A
  // even if the user switches to Account B before the debounce fires.
  const pendingSyncAccountsRef = useRef({});
  const debounceSyncTimersRef = useRef({});

  const queueDeferredSync = useCallback((explicitUpdatedLogs = null, opts = {}) => {
    const p = getActiveUserProfile();
    if (!p || p.canCloudSync !== true) {
      pendingSyncAccountsRef.current = {};
      setHasUnsyncedChanges(false);
      return;
    }
    const acct = activeAccountIdRef.current || 'default';
    const prev = pendingSyncAccountsRef.current[acct] || {};
    pendingSyncAccountsRef.current[acct] = {
      skipFastPath: prev.skipFastPath || (opts && opts.skipFastPath === true)
    };
    setHasUnsyncedChanges(true);

    if (debounceSyncTimersRef.current[acct]) clearTimeout(debounceSyncTimersRef.current[acct]);
    debounceSyncTimersRef.current[acct] = setTimeout(() => {
      delete debounceSyncTimersRef.current[acct];
      const flags = pendingSyncAccountsRef.current[acct] || {};
      const stats = acct === activeAccountIdRef.current ? (dailyStatsMapRef.current || {}) : {};
      executeTwoTierSync(stats, flags.skipFastPath ? { skipFastPath: true } : {}, acct).then(res => {
        if (res && res.success) {
          delete pendingSyncAccountsRef.current[acct];
        }
        setHasUnsyncedChanges(Object.keys(pendingSyncAccountsRef.current).length > 0);
      }).catch(e => console.warn('Debounced sync note:', e));
    }, 1500);
  }, [activeAccountIdRef, dailyStatsMapRef]);

  useEffect(() => {
    return () => {
      for (const t of Object.values(debounceSyncTimersRef.current)) clearTimeout(t);
      debounceSyncTimersRef.current = {};
    };
  }, []);

  const handleAuthenticatedUser = useCallback((profile) => {
    setUserProfile(profile);
    if (profile && profile.canCloudSync === true) {
      executeTwoTierSync({}, { force: true }, activeAccountId);
    }
  }, [activeAccountId]);

  // Listen to sync broadcasts without overriding user-picked dates and isolated by account
  useEffect(() => {
    const unsubscribe = subscribeSyncStatus((statusPayload) => {
      const payloadAccountId = statusPayload.accountId;
      if (payloadAccountId && payloadAccountId !== activeAccountId) {
        return;
      }

      setSyncState(statusPayload);
      if (statusPayload.profile !== undefined) {
        setUserProfile(prev => {
          if (!prev && !statusPayload.profile) return null;
          if (!prev || !statusPayload.profile) return statusPayload.profile;
          if (
            prev.id === statusPayload.profile.id &&
            prev.canCloudSync === statusPayload.profile.canCloudSync &&
            prev.dailyImageLimit === statusPayload.profile.dailyImageLimit &&
            prev.planTier === statusPayload.profile.planTier &&
            prev.isBlocked === statusPayload.profile.isBlocked &&
            prev.name === statusPayload.profile.name &&
            prev.email === statusPayload.profile.email &&
            prev.avatarUrl === statusPayload.profile.avatarUrl
          ) {
            return prev;
          }
          if (prev && !prev.canCloudSync && statusPayload.profile.canCloudSync) {
            setTimeout(() => {
              executeTwoTierSync({}, { force: true }, activeAccountId);
            }, 150);
          }
          return statusPayload.profile;
        });
      }

      if (statusPayload.syncedSummaries && Object.keys(statusPayload.syncedSummaries).length > 0 && setSummaries && summariesRef) {
        const tombstones = getDeletedSessionsTombstones(activeAccountIdRef.current);
        const nextSummaries = { ...(summariesRef.current || {}) };
        let changed = false;
        for (const [d, remoteSum] of Object.entries(statusPayload.syncedSummaries)) {
          if (tombstones[d] || !remoteSum) continue;
          if (!nextSummaries[d]) {
            nextSummaries[d] = remoteSum;
            changed = true;
          }
        }
        if (changed) {
          summariesRef.current = nextSummaries;
          setSummaries(nextSummaries);
          saveSummariesToStorage(nextSummaries, activeAccountIdRef.current).catch(() => {});
        }
      }

      if (statusPayload.hasNewLogs && statusPayload.syncedLogs && Object.keys(statusPayload.syncedLogs).length > 0) {
        const tombstones = getDeletedSessionsTombstones(activeAccountIdRef.current);
        const prevLogs = logsRef.current || {};
        const merged = { ...statusPayload.syncedLogs };
        for (const [date, content] of Object.entries(prevLogs)) {
          if (!tombstones[date] && merged[date] === undefined && content !== undefined) {
            merged[date] = content;
          }
        }
        setLogs(merged);
        const sorted = Object.keys(merged).sort().reverse();

        if (sorted.length > 0) {
          setSessionDate(prev => {
            if (prev && merged[prev] !== undefined) return prev;
            if (userLockedSessionDateRef.current && prev) return prev;
            return (prev && merged[prev]) ? prev : sorted[0];
          });
          if (importHandlersRef.current) {
            importHandlersRef.current.setSelectedDate(prev => {
              if (prev && merged[prev] !== undefined) return prev;
              if (importHandlersRef.current.isDateManuallyLockedRef.current && prev) return prev;
              return (prev && merged[prev]) ? prev : sorted[0];
            });
          }
        }
      }
    });
    return unsubscribe;
  }, [activeAccountId, activeAccountIdRef, logsRef, setLogs, setSessionDate, userLockedSessionDateRef, importHandlersRef]);

  // Deferred Background Sync (Flushes every 1 min ONLY if actual changes occurred)
  useEffect(() => {
    const syncInterval = setInterval(() => {
      const pendingAccts = Object.keys(pendingSyncAccountsRef.current);
      if (pendingAccts.length === 0) return;
      const p = getActiveUserProfile();
      if (!p || p.canCloudSync !== true) {
        pendingSyncAccountsRef.current = {};
        setHasUnsyncedChanges(false);
        return;
      }
      for (const acct of pendingAccts) {
        const flags = pendingSyncAccountsRef.current[acct] || {};
        const stats = acct === activeAccountId ? (dailyStatsMap || {}) : {};
        executeTwoTierSync(stats, flags.skipFastPath ? { skipFastPath: true } : {}, acct).then(res => {
          if (res && res.success) {
            delete pendingSyncAccountsRef.current[acct];
          }
          setHasUnsyncedChanges(Object.keys(pendingSyncAccountsRef.current).length > 0);
        }).catch(e => console.warn('Deferred sync note:', e));
      }
    }, 60 * 1000);

    return () => clearInterval(syncInterval);
  }, [dailyStatsMap, activeAccountId]);

  // Window Focus Sync (Rate-limited to 60s cooldown, always targets active account)
  useEffect(() => {
    const lastFocusSyncTimeRef = { current: 0 };
    const handleWindowFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncTimeRef.current < 60000) return;
      lastFocusSyncTimeRef.current = now;

      const acct = activeAccountIdRef.current;
      refreshUserProfile().then(refreshed => {
        const p = refreshed || getActiveUserProfile();
        if (p && p.canCloudSync === true) {
          executeTwoTierSync({}, {}, acct);
        }
      }).catch(() => {
        const p = getActiveUserProfile();
        if (p && p.canCloudSync === true) {
          executeTwoTierSync({}, {}, acct);
        }
      });
    };
    window.addEventListener('focus', handleWindowFocus);
    return () => window.removeEventListener('focus', handleWindowFocus);
  }, [activeAccountIdRef]);

  return {
    userProfile,
    setUserProfile,
    showAuthModal,
    setShowAuthModal,
    syncState,
    hasUnsyncedChanges,
    queueDeferredSync,
    handleAuthenticatedUser
  };
}
