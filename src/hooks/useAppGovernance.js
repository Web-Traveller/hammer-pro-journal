import { useState, useEffect, useCallback, useRef } from 'react';
import { HubClient, HubUpdaterManager } from '@tauri-plugin/hub';
import { refreshUserProfile } from '../services/authService';
import { checkAppVersionStatus } from '../services/versionService';
import { checkLicenseAndAccess } from '../services/licenseService';
import { fetchActiveBroadcast, dismissBroadcast } from '../services/broadcastService';
import { APP_VERSION, APP_FULL_NAME } from '../version';

function isMobileRuntime() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /android|iphone|ipad|ipod|mobile/i.test(ua) ||
    (typeof window !== 'undefined' && (window.Capacitor !== undefined || window.isNativeMobile === true))
  );
}

/**
 * Manages app updates, version gate, broadcast announcements, and licensing.
 * - Desktop: uses unified `@tauri-plugin/hub` (Neon + HubUpdaterManager with 30-day licensing-gated grace).
 * - Mobile: stays on Supabase (`versionService`, `broadcastService`, `licenseService`).
 */
export function useAppGovernance({ activeAccountId, userProfile, showToast }) {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState('');
  const [availableUpdateVersion, setAvailableUpdateVersion] = useState(null);
  const [isInstallingUpdate, setIsInstallingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [versionStatus, setVersionStatus] = useState(null);
  const [activeBroadcast, setActiveBroadcast] = useState(null);
  const [hubBlockStatus, setHubBlockStatus] = useState(null);
  const [isRecheckingBlock, setIsRecheckingBlock] = useState(false);
  const [workstationId, setWorkstationId] = useState('');
  const [licenseCheck, setLicenseCheck] = useState(null);
  const [showLicenseModal, setShowLicenseModal] = useState(false);

  const isMobile = isMobileRuntime();
  const hubClientRef = useRef(null);
  const updaterRef = useRef(null);

  const handleDismissBroadcast = useCallback(() => {
    if (activeBroadcast?.id) {
      dismissBroadcast(activeBroadcast.id);
    }
    setActiveBroadcast(null);
  }, [activeBroadcast]);

  // Desktop: initialize unified HubClient + HubUpdaterManager
  useEffect(() => {
    if (isMobile) return;

    const updater = new HubUpdaterManager({
      appVersion: APP_VERSION,
      silentOnClose: true,
      initialDelayMs: 3500,
      periodicIntervalMs: 30 * 60 * 1000,
      closeInstallTimeoutMs: 5000,
      licensingEnabled: false,
      gracePeriodDays: 30
    });
    updaterRef.current = updater;

    const unsubUpdater = updater.subscribe((st) => {
      if (st.statusMessage) setUpdateStatus(st.statusMessage);
      setCheckingUpdate(st.isChecking);
      setAvailableUpdateVersion(st.availableVersion || null);
      setIsInstallingUpdate(st.isDownloading || st.status === 'installing');
      setDownloadProgress(st.downloadProgress || 0);
    });
    updater.startBackground();

    const hub = new HubClient({
      appId: 'hammer-pro-journal',
      appName: APP_FULL_NAME,
      appVersion: APP_VERSION,
      licensingEnabled: false,
      initialCheckDelayMs: 1500
    });
    hubClientRef.current = hub;

    const unsubHub = hub.subscribe((snap) => {
      if (snap.workstation_id) {
        setWorkstationId(snap.workstation_id);
      }
      if (snap.allowed === false) {
        setHubBlockStatus({
          isBlocked: true,
          reason: snap.block_reason || 'Access to this workstation has been restricted by the administrator.',
          code: snap.block_code || 'DEVICE_BLOCKED',
          workstationId: snap.workstation_id || ''
        });
      } else {
        setHubBlockStatus(null);
      }

      if (snap.latest_version || snap.min_supported_version) {
        const gate = updater.evaluateVersionGate(snap.latest_version, snap.min_supported_version);
        if (gate.forceUpdate) {
          setVersionStatus({
            ...gate,
            isMobile: false,
            isAndroid: false
          });
        }
      }
      if (snap.announcement && snap.announcement.id) {
        setActiveBroadcast({
          id: snap.announcement.id,
          title: snap.announcement.title,
          message: snap.announcement.body,
          severity: snap.announcement.severity || 'info'
        });
      }
    });

    void hub.start();

    return () => {
      unsubUpdater();
      unsubHub();
      updater.stopBackground();
      hub.stop();
    };
  }, [isMobile]);

  // Mobile: stays on Supabase version gate & broadcast; Desktop still refreshes Supabase profile entitlements
  useEffect(() => {
    if (isMobile) {
      checkAppVersionStatus().then(status => {
        if (status) setVersionStatus(status);
      });
      fetchActiveBroadcast().then(b => {
        if (b) setActiveBroadcast(b);
      });
    }
    refreshUserProfile().catch(() => { });
  }, [activeAccountId, isMobile]);

  const handleRecheckLicense = useCallback(async () => {
    const res = await checkLicenseAndAccess(userProfile);
    if (res) setLicenseCheck(res);
  }, [userProfile]);

  useEffect(() => {
    handleRecheckLicense();
  }, [handleRecheckLicense]);

  const handleManualCheckUpdate = useCallback(async () => {
    if (isMobile || !updaterRef.current) {
      showToast("Updates on mobile are handled via APK download.", "info");
      return;
    }
    setCheckingUpdate(true);
    setUpdateStatus("Checking for updates...");
    try {
      const hasUpdate = await updaterRef.current.checkForUpdates(true);
      if (hasUpdate) {
        const st = updaterRef.current.getState();
        showToast(`New version v${st.availableVersion} available.`, "info");
      } else {
        setUpdateStatus("You are on the latest version.");
        showToast("You are on the latest version.", "info");
      }
    } catch (e) {
      console.error('[UPDATER] Manual update check error:', e);
      setUpdateStatus("You are on the latest version.");
      showToast("You are on the latest version.", "info");
    } finally {
      setCheckingUpdate(false);
    }
  }, [isMobile, showToast]);

  const handleInstallUpdate = useCallback(async () => {
    if (isMobile || !updaterRef.current) return;
    try {
      await updaterRef.current.installUpdate();
    } catch (e) {
      console.error('[UPDATER] Install update error:', e);
      showToast("Failed to install update.", "error");
    }
  }, [isMobile, showToast]);

  const handleRecheckHubAccess = useCallback(async () => {
    if (!hubClientRef.current) return;
    setIsRecheckingBlock(true);
    try {
      const snap = await hubClientRef.current.sendHeartbeat();
      if (snap && snap.allowed !== false) {
        setHubBlockStatus(null);
        showToast("Access restored!", "success");
      } else {
        showToast("Device is still restricted.", "info");
      }
    } catch (e) {
      showToast("Unable to reach server. Try again shortly.", "error");
    } finally {
      setIsRecheckingBlock(false);
    }
  }, [showToast]);

  return {
    checkingUpdate,
    updateStatus,
    availableUpdateVersion,
    isInstallingUpdate,
    downloadProgress,
    versionStatus,
    activeBroadcast,
    hubBlockStatus,
    isRecheckingBlock,
    workstationId,
    handleDismissBroadcast,
    licenseCheck,
    showLicenseModal,
    setShowLicenseModal,
    handleRecheckLicense,
    handleManualCheckUpdate,
    handleInstallUpdate,
    handleRecheckHubAccess
  };
}
