import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchStockMarketData, parseLogFile } from '../parser';
import { getTimezone, setTimezoneSetting } from '../services/timeService';
import {
  listLogDatesFromStorage,
  loadSingleLogFromStorage,
  loadSummariesFromStorage,
  saveSummariesToStorage,
  saveLogToStorage,
  deleteLogFromStorage,
  loadSettingsFromStorage,
  saveSettingsToStorage,
  loadJournalFromStorage,
  loadScreenshotsFromStorage,
  cleanExpiredBackupRevisions
} from '../services/storageService';
import {
  getActiveUserProfile,
  executeTwoTierSync,
  fetchOnDemandSessionLog,
  fetchOnDemandSessionScreenshots,
  deleteSessionFromCloud
} from '../services/authService';
import { extractDaySummary, getLogContentFingerprint } from '../utils/summaryUtils';

// Feature Sub-Hooks
import { useAccountState } from './useAccountState';
import { useCloudSyncState } from './useCloudSyncState';
import { useAppGovernance } from './useAppGovernance';
import { useScreenshotHandlers } from './useScreenshotHandlers';
import { useImportHandlers } from './useImportHandlers';
import { useAnalyticsMemos } from './useAnalyticsMemos';
import { useSessionBackupActions } from './useSessionBackupActions';

export function useTradingState() {
  // 1. Navigation & Global Toast
  const [currentView, setCurrentView] = useState('singleSession');
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ msg, type });
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  // 2. Multi-Account Management
  const accountState = useAccountState(showToast);
  const { activeAccountId } = accountState;
  const activeAccountIdRef = useRef(activeAccountId);
  activeAccountIdRef.current = activeAccountId;

  // 3. Core Logs, Summaries & Session Date State
  const [logs, setLogs] = useState({});
  const [summaries, setSummaries] = useState({});
  const [sessionDate, setSessionDate] = useState('');
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const userLockedSessionDateRef = useRef(false);
  const logsRef = useRef({});
  logsRef.current = logs;
  const summariesRef = useRef({});
  summariesRef.current = summaries;

  const handleSetSessionDate = useCallback((newDate) => {
    if (newDate) userLockedSessionDateRef.current = true;
    setSessionDate(newDate);
  }, []);

  // 4. User Settings & Timezone
  const [settings, setSettings] = useState({
    dateFormat: 'DD-MM-YY',
    journalTopTradesCount: 2,
    enableFees: false,
    feeMode: 'auto',
    feePerShare: 0.04,
    enableMonthlyPlatformFee: false,
    monthlyPlatformFee: 150,
    silentUpdates: true,
    cloudProvider: 'supabase_cloud',
    supabaseUrl: '',
    supabaseAnonKey: '',
    gdriveSyncPath: '',
    gdriveFolderId: '',
    gdriveAccessToken: '',
    r2BackupUrl: '',
    r2AccountId: '',
    r2Bucket: '',
    r2AccessKey: '',
    r2SecretKey: '',
    timezoneGroundTruth: 'US_EASTERN'
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [timezone, setTimezone] = useState(getTimezone());
  const timezoneRef = useRef(timezone);
  timezoneRef.current = timezone;

  // 5. Session Drawer & View-Specific UI State
  const [archivedJournalNote, setArchivedJournalNote] = useState('');
  const [editingSessionLog, setEditingSessionLog] = useState('');
  const [expandedStockFills, setExpandedStockFills] = useState({});
  const [sessionTab, setSessionTab] = useState('stocks');
  const [dashboardMonthFilter, setDashboardMonthFilter] = useState('ALL');
  const [stockViewMode, setStockViewMode] = useState('simple');
  const [selectedStockTicker, setSelectedStockTicker] = useState(null);
  const [stockMarketMeta, setStockMarketMeta] = useState(null);
  const [customStockSearchInput, setCustomStockSearchInput] = useState('');
  const [heatmapActiveOnly, setHeatmapActiveOnly] = useState(true);
  const [selectedHeatmapYear, setSelectedHeatmapYear] = useState(new Date().getFullYear());
  const [showSessionCalendar, setShowSessionCalendar] = useState(false);
  const [sessionPopYear, setSessionPopYear] = useState(new Date().getFullYear());
  const [sessionPopMonth, setSessionPopMonth] = useState(new Date().getMonth());
  const sessionCalendarRef = useRef(null);
  const [deleteConfirmationDate, setDeleteConfirmationDate] = useState(null);

  // 6. Per-Day Summary Helpers
  const upsertDaySummary = useCallback((dateStr, rawContent, acct = activeAccountIdRef.current) => {
    if (!dateStr || !rawContent) return;
    try {
      const s = settingsRef.current || {};
      const tz = timezoneRef.current || 'US_EASTERN';
      const analysis = parseLogFile(rawContent, 0, false, s.dateFormat, tz, s.journalTopTradesCount ?? 2);
      if (!analysis) return;
      const summary = extractDaySummary(analysis, getLogContentFingerprint(rawContent), s.dateFormat, tz);
      if (!summary) return;
      const next = { ...summariesRef.current, [dateStr]: summary };
      summariesRef.current = next;
      setSummaries(next);
      saveSummariesToStorage(next, acct).catch(() => {});
    } catch (e) {
      console.warn(`Summary update warning for ${dateStr}:`, e);
    }
  }, []);

  const removeDaySummary = useCallback((dateStr, acct = activeAccountIdRef.current) => {
    if (!dateStr || !summariesRef.current[dateStr]) return;
    const next = { ...summariesRef.current };
    delete next[dateStr];
    summariesRef.current = next;
    setSummaries(next);
    saveSummariesToStorage(next, acct).catch(() => {});
  }, []);

  // 7. Cloud Sync State
  const dailyStatsMapRef = useRef({});
  const importHandlersRef = useRef(null);
  const cloudSync = useCloudSyncState({
    activeAccountId,
    activeAccountIdRef,
    logsRef,
    setLogs,
    summariesRef,
    setSummaries,
    dailyStatsMap: dailyStatsMapRef.current,
    dailyStatsMapRef,
    setSessionDate,
    userLockedSessionDateRef,
    importHandlersRef
  });
  const { userProfile, queueDeferredSync } = cloudSync;

  // 8. Governance (Updates, Version Gate, Broadcasts, Licensing)
  const governance = useAppGovernance({ activeAccountId, userProfile, showToast });
  const { licenseCheck } = governance;

  // 9. Screenshots & Imports
  const screenshotHandlers = useScreenshotHandlers({
    sessionDate,
    licenseCheck,
    userProfile,
    showToast,
    onQueueSync: queueDeferredSync,
    activeAccountId
  });

  const importHandlers = useImportHandlers({
    logs,
    setLogs,
    setSessionDate: handleSetSessionDate,
    setCurrentView,
    settings,
    licenseCheck,
    showToast,
    onQueueSync: queueDeferredSync,
    onSummaryUpsert: upsertDaySummary,
    activeAccountId
  });
  importHandlersRef.current = importHandlers;

  // 10. Analytics Memos
  const analyticsMemos = useAnalyticsMemos({
    logs,
    summaries,
    sessionDate,
    settings,
    timezone,
    dashboardMonthFilter,
    selectedStockTicker,
    selectedHeatmapYear,
    heatmapActiveOnly
  });
  const { dailyStatsMap, overallAnalytics, singleSessionAnalytics, availableMonths } = analyticsMemos;
  dailyStatsMapRef.current = dailyStatsMap;

  // 11. Boot & Account Switch Initialization (Summaries + Active Session Only)
  useEffect(() => {
    let isCurrent = true;

    setLogs({});
    setSummaries({});
    summariesRef.current = {};
    setSessionDate('');
    setIsLoadingSession(true);
    setArchivedJournalNote('');
    setEditingSessionLog('');
    userLockedSessionDateRef.current = false;
    screenshotHandlers.setSessionScreenshots([]);

    async function initData() {
      try {
        cleanExpiredBackupRevisions(14, activeAccountId);
        const [loadedSettings, loadedSummaries, logDates] = await Promise.all([
          loadSettingsFromStorage(),
          loadSummariesFromStorage(activeAccountId),
          listLogDatesFromStorage(activeAccountId)
        ]);
        if (!isCurrent) return;

        const effectiveSettings = loadedSettings ? { ...settingsRef.current, ...loadedSettings } : settingsRef.current;
        if (loadedSettings) {
          setSettings(prev => ({ ...prev, ...loadedSettings }));
        }

        const safeSummaries = (loadedSummaries && typeof loadedSummaries === 'object') ? loadedSummaries : {};
        summariesRef.current = safeSummaries;
        setSummaries(safeSummaries);

        const allDates = Array.from(new Set([
          ...(Array.isArray(logDates) ? logDates : []),
          ...Object.keys(safeSummaries)
        ])).sort().reverse();

        if (allDates.length > 0) {
          const defaultSession = allDates[0];
          const latestRaw = await loadSingleLogFromStorage(defaultSession, activeAccountId);
          if (!isCurrent) return;

          if (latestRaw) {
            setLogs({ [defaultSession]: latestRaw });
            if (!safeSummaries[defaultSession] || safeSummaries[defaultSession].v !== 3) {
              upsertDaySummary(defaultSession, latestRaw, activeAccountId);
            }
          }
          setSessionDate(defaultSession);
          importHandlers.setSelectedDate(defaultSession);
          setIsLoadingSession(false);

          const firstYear = parseInt(defaultSession.split('-')[0], 10);
          if (!isNaN(firstYear)) {
            setSelectedHeatmapYear(firstYear);
            setSessionPopYear(firstYear);
            importHandlers.setImportPopYear(firstYear);
          }

          const missingDates = (logDates || []).filter(d => d !== defaultSession && (!safeSummaries[d] || safeSummaries[d].v !== 3));
          if (missingDates.length > 0) {
            (async () => {
              let working = { ...summariesRef.current };
              const BATCH_SIZE = 5;
              for (let i = 0; i < missingDates.length; i += BATCH_SIZE) {
                if (!isCurrent) return;
                const batch = missingDates.slice(i, i + BATCH_SIZE);
                for (const d of batch) {
                  const raw = await loadSingleLogFromStorage(d, activeAccountId);
                  if (!isCurrent) return;
                  if (raw) {
                    try {
                      const tz = timezoneRef.current || 'US_EASTERN';
                      const analysis = parseLogFile(raw, 0, false, effectiveSettings.dateFormat, tz, effectiveSettings.journalTopTradesCount ?? 2);
                      const summary = extractDaySummary(analysis, getLogContentFingerprint(raw), effectiveSettings.dateFormat, tz);
                      if (summary) working[d] = summary;
                    } catch (e) { }
                  }
                }
                summariesRef.current = { ...working };
                setSummaries(summariesRef.current);
                await new Promise(r => setTimeout(r, 10));
              }
              if (isCurrent) {
                await saveSummariesToStorage(summariesRef.current, activeAccountId);
              }
            })();
          }
        } else {
          setLogs({});
          const today = new Date().toISOString().slice(0, 10);
          setSessionDate(today);
          importHandlers.setSelectedDate(today);
          setIsLoadingSession(false);
        }

        const profile = getActiveUserProfile();
        if (!isCurrent) return;
        cloudSync.setUserProfile(profile);

        if (profile && profile.canCloudSync === true) {
          const syncRes = await executeTwoTierSync({}, {}, activeAccountId);
          if (!isCurrent) return;
          const nextSummaries = { ...summariesRef.current };
          let updatedAny = false;

          if (syncRes && syncRes.syncedSummaries) {
            for (const [d, remoteSum] of Object.entries(syncRes.syncedSummaries)) {
              if (remoteSum && !nextSummaries[d]) {
                nextSummaries[d] = remoteSum;
                updatedAny = true;
              }
            }
          }

          if (syncRes && syncRes.hasNewLogs && syncRes.syncedLogs && Object.keys(syncRes.syncedLogs).length > 0) {
            setLogs(prev => ({ ...prev, ...syncRes.syncedLogs }));
            for (const [d, raw] of Object.entries(syncRes.syncedLogs)) {
              if (!raw) continue;
              const fp = getLogContentFingerprint(raw);
              if (!nextSummaries[d] || nextSummaries[d].fingerprint !== fp) {
                try {
                  const tz = timezoneRef.current || 'US_EASTERN';
                  const analysis = parseLogFile(raw, 0, false, effectiveSettings.dateFormat, tz, effectiveSettings.journalTopTradesCount ?? 2);
                  const summary = extractDaySummary(analysis, fp, effectiveSettings.dateFormat, tz);
                  if (summary) {
                    nextSummaries[d] = summary;
                    updatedAny = true;
                  }
                } catch (e) { }
              }
            }
          }

          if (updatedAny) {
            summariesRef.current = nextSummaries;
            setSummaries(nextSummaries);
            saveSummariesToStorage(nextSummaries, activeAccountId).catch(() => {});
          }
        }
      } catch (err) {
        if (!isCurrent) return;
        console.error("Initialization error:", err);
        setIsLoadingSession(false);
      }
    }
    initData();

    return () => { isCurrent = false; };
  }, [activeAccountId]);

  // 12. Outside Click Listener for Calendar Popovers
  useEffect(() => {
    function handleClickOutside(event) {
      if (sessionCalendarRef.current && !sessionCalendarRef.current.contains(event.target)) {
        setShowSessionCalendar(false);
      }
      if (importHandlers.importCalendarRef.current && !importHandlers.importCalendarRef.current.contains(event.target)) {
        importHandlers.setShowImportCalendar(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [importHandlers.importCalendarRef]);

  // 13. On-Demand Session Assets & Raw Log Loader
  useEffect(() => {
    if (!sessionDate) return;
    let isCurrent = true;
    async function loadSessionAssets() {
      const needsLogFetch = !logsRef.current[sessionDate];
      if (needsLogFetch) setIsLoadingSession(true);
      try {
        const archivedNote = await loadJournalFromStorage(sessionDate, activeAccountId);
        if (!isCurrent) return;
        setArchivedJournalNote(archivedNote || '');

        let imgs = await loadScreenshotsFromStorage(sessionDate, activeAccountId);
        if (!imgs || imgs.length === 0) {
          imgs = await fetchOnDemandSessionScreenshots(sessionDate, activeAccountId);
        }
        if (!isCurrent) return;
        screenshotHandlers.setSessionScreenshots(imgs || []);

        if (logsRef.current[sessionDate]) {
          setEditingSessionLog(logsRef.current[sessionDate]);
        } else {
          const diskLog = await loadSingleLogFromStorage(sessionDate, activeAccountId);
          if (!isCurrent) return;
          if (diskLog) {
            setLogs(prev => ({ ...prev, [sessionDate]: diskLog }));
            setEditingSessionLog(diskLog);
          } else {
            const fetchedLog = await fetchOnDemandSessionLog(sessionDate, activeAccountId);
            if (!isCurrent) return;
            if (fetchedLog) {
              setLogs(prev => ({ ...prev, [sessionDate]: fetchedLog }));
              setEditingSessionLog(fetchedLog);
              upsertDaySummary(sessionDate, fetchedLog, activeAccountId);
            } else {
              setEditingSessionLog('');
            }
          }
        }
      } catch (e) {
        console.error("Error loading session assets:", e);
      } finally {
        if (isCurrent && needsLogFetch) setIsLoadingSession(false);
      }
    }
    loadSessionAssets();
    return () => { isCurrent = false; };
  }, [sessionDate, activeAccountId]);

  useEffect(() => {
    if (sessionDate && logs[sessionDate] && !editingSessionLog) {
      setEditingSessionLog(logs[sessionDate]);
    }
  }, [sessionDate, logs]);

  // 14. Stock Analysis Ticker Metadata
  useEffect(() => {
    if (currentView === 'stockAnalysis' && !selectedStockTicker && overallAnalytics?.tickerStats?.length > 0) {
      setSelectedStockTicker(overallAnalytics.tickerStats[0].symbol);
    }
  }, [currentView, overallAnalytics, selectedStockTicker]);

  useEffect(() => {
    if (selectedStockTicker) {
      fetchStockMarketData(selectedStockTicker).then(data => {
        if (data) setStockMarketMeta(data);
      }).catch(err => console.warn("Finviz metadata fetch failed:", err));
    }
  }, [selectedStockTicker]);

  const handleRefreshStockMeta = useCallback((ticker) => {
    const sym = ticker || selectedStockTicker;
    if (sym) {
      fetchStockMarketData(sym, true).then(data => {
        if (data) setStockMarketMeta(data);
      }).catch(err => console.warn("Finviz metadata refresh failed:", err));
    }
  }, [selectedStockTicker]);

  // 15. User Actions
  const handleTimezoneChange = useCallback((newZone) => {
    setTimezone(newZone);
    setTimezoneSetting(newZone);
    showToast(`Timezone changed to ${newZone === 'INDIA_IST' ? '🇮🇳 India (IST)' : '🇺🇸 US Eastern (EDT)'}`, 'info');
  }, [showToast]);

  const handleSaveSettings = useCallback(async (newSettings) => {
    const updated = { ...newSettings };
    if ('enableJournal' in updated) delete updated.enableJournal;
    setSettings(updated);
    await saveSettingsToStorage(updated);
    showToast("Settings saved successfully!", "success");
  }, [showToast]);

  const handlePrevMonth = useCallback(() => {
    if (availableMonths.length === 0) return;
    if (dashboardMonthFilter === 'ALL') {
      setDashboardMonthFilter(availableMonths[0]);
    } else {
      const idx = availableMonths.indexOf(dashboardMonthFilter);
      if (idx < availableMonths.length - 1) setDashboardMonthFilter(availableMonths[idx + 1]);
    }
  }, [availableMonths, dashboardMonthFilter]);

  const handleNextMonth = useCallback(() => {
    if (availableMonths.length === 0) return;
    if (dashboardMonthFilter === 'ALL') {
      setDashboardMonthFilter(availableMonths[availableMonths.length - 1]);
    } else {
      const idx = availableMonths.indexOf(dashboardMonthFilter);
      if (idx > 0) setDashboardMonthFilter(availableMonths[idx - 1]);
    }
  }, [availableMonths, dashboardMonthFilter]);

  const handleSaveEditedSessionLog = useCallback(async () => {
    if (!sessionDate || !editingSessionLog.trim()) return;
    await saveLogToStorage(sessionDate, editingSessionLog, activeAccountId);
    setLogs(prev => ({ ...prev, [sessionDate]: editingSessionLog }));
    upsertDaySummary(sessionDate, editingSessionLog, activeAccountId);
    showToast(`Session log re-parsed for ${sessionDate}!`, "success");
    queueDeferredSync();
  }, [sessionDate, editingSessionLog, showToast, queueDeferredSync, activeAccountId, upsertDaySummary]);

  const handleCopyRawLog = useCallback((text) => {
    navigator.clipboard.writeText(text);
    showToast("Raw log copied to clipboard!", "info");
  }, [showToast]);

  const toggleStockFillDrawer = useCallback((symbol) => {
    setExpandedStockFills(prev => ({ ...prev, [symbol]: !prev[symbol] }));
  }, []);

  const handleDeleteLog = useCallback((date) => setDeleteConfirmationDate(date), []);

  const handleConfirmDeleteLog = useCallback(async () => {
    if (!deleteConfirmationDate) return;
    const date = deleteConfirmationDate;
    await deleteLogFromStorage(date, activeAccountId);
    const updated = { ...logs };
    delete updated[date];
    setLogs(updated);
    removeDaySummary(date, activeAccountId);
    const remaining = Array.from(new Set([
      ...Object.keys(updated),
      ...Object.keys(summariesRef.current || {})
    ])).sort().reverse();
    setSessionDate(remaining[0] || '');
    setDeleteConfirmationDate(null);
    showToast(`Session ${date} deleted.`, "info");
    await deleteSessionFromCloud(date, activeAccountId);
  }, [deleteConfirmationDate, logs, showToast, activeAccountId, removeDaySummary]);

  const backupActions = useSessionBackupActions({
    singleSessionAnalytics,
    sessionDate,
    timezone,
    activeAccountId,
    showToast
  });

  return {
    currentView,
    setCurrentView,
    logs,
    sessionDate,
    isLoadingSession,
    setSessionDate: handleSetSessionDate,
    selectedDate: importHandlers.selectedDate,
    setSelectedDate: importHandlers.handleSelectImportDate,
    pastedText: importHandlers.pastedText,
    setPastedText: importHandlers.setPastedText,
    pendingScreenshots: importHandlers.pendingScreenshots,
    setPendingScreenshots: importHandlers.setPendingScreenshots,
    sessionScreenshots: screenshotHandlers.sessionScreenshots,
    activeLightboxImg: screenshotHandlers.activeLightboxImg,
    setActiveLightboxImg: screenshotHandlers.setActiveLightboxImg,
    archivedJournalNote,
    editingSessionLog,
    setEditingSessionLog,
    expandedStockFills,
    sessionTab,
    setSessionTab,
    settings,
    timezone,
    dashboardMonthFilter,
    setDashboardMonthFilter,
    stockViewMode,
    setStockViewMode,
    selectedStockTicker,
    setSelectedStockTicker,
    stockMarketMeta,
    handleRefreshStockMeta,
    customStockSearchInput,
    setCustomStockSearchInput,
    heatmapActiveOnly,
    setHeatmapActiveOnly,
    selectedHeatmapYear,
    setSelectedHeatmapYear,
    showPreImportModal: importHandlers.showPreImportModal,
    setShowPreImportModal: importHandlers.setShowPreImportModal,
    preImportReport: importHandlers.preImportReport,
    deleteConfirmationDate,
    setDeleteConfirmationDate,
    toastMessage,
    showToast,
    checkingUpdate: governance.checkingUpdate,
    updateStatus: governance.updateStatus,
    availableUpdateVersion: governance.availableUpdateVersion,
    isInstallingUpdate: governance.isInstallingUpdate,
    downloadProgress: governance.downloadProgress,
    versionStatus: governance.versionStatus,
    activeBroadcast: governance.activeBroadcast,
    hubBlockStatus: governance.hubBlockStatus,
    isRecheckingBlock: governance.isRecheckingBlock,
    workstationId: governance.workstationId,
    handleDismissBroadcast: governance.handleDismissBroadcast,
    licenseCheck: governance.licenseCheck,
    showLicenseModal: governance.showLicenseModal,
    setShowLicenseModal: governance.setShowLicenseModal,
    handleRecheckLicense: governance.handleRecheckLicense,
    userProfile: cloudSync.userProfile,
    setUserProfile: cloudSync.setUserProfile,
    showAuthModal: cloudSync.showAuthModal,
    setShowAuthModal: cloudSync.setShowAuthModal,
    syncState: cloudSync.syncState,
    hasUnsyncedChanges: cloudSync.hasUnsyncedChanges,
    handleAuthenticatedUser: cloudSync.handleAuthenticatedUser,
    accounts: accountState.accounts,
    activeAccountId: accountState.activeAccountId,
    activeAccount: accountState.activeAccount,
    showAccountsModal: accountState.showAccountsModal,
    setShowAccountsModal: accountState.setShowAccountsModal,
    handleSwitchAccount: accountState.handleSwitchAccount,
    handleCreateAccount: accountState.handleCreateAccount,
    handleUpdateAccount: accountState.handleUpdateAccount,
    handleDeleteAccount: accountState.handleDeleteAccount,
    showSessionCalendar,
    setShowSessionCalendar,
    sessionPopYear,
    setSessionPopYear,
    sessionPopMonth,
    setSessionPopMonth,
    sessionCalendarRef,
    showImportCalendar: importHandlers.showImportCalendar,
    setShowImportCalendar: importHandlers.setShowImportCalendar,
    importPopYear: importHandlers.importPopYear,
    setImportPopYear: importHandlers.setImportPopYear,
    importPopMonth: importHandlers.importPopMonth,
    setImportPopMonth: importHandlers.setImportPopMonth,
    importCalendarRef: importHandlers.importCalendarRef,
    dailyStatsMap,
    singleSessionAnalytics,
    availableMonths,
    availableYears: analyticsMemos.availableYears,
    filteredDashboardAnalytics: analyticsMemos.filteredDashboardAnalytics,
    overallAnalytics,
    hourlyAnalytics: analyticsMemos.hourlyAnalytics,
    selectedStockPersonalHistory: analyticsMemos.selectedStockPersonalHistory,
    globalECNAnalytics: analyticsMemos.globalECNAnalytics,
    heatmapData: analyticsMemos.heatmapData,
    getHeatmapDayColor: analyticsMemos.getHeatmapDayColor,
    handleTimezoneChange,
    handleSaveSettings,
    handlePrevMonth,
    handleNextMonth,
    handleSaveEditedSessionLog,
    handleCopyRawLog,
    toggleStockFillDrawer,
    handleInlineScreenshotSelect: screenshotHandlers.handleInlineScreenshotSelect,
    handleDeleteSessionScreenshot: screenshotHandlers.handleDeleteSessionScreenshot,
    handlePasteChange: importHandlers.handlePasteChange,
    handleFileSelect: importHandlers.handleFileSelect,
    handleRemovePendingScreenshot: importHandlers.handleRemovePendingScreenshot,
    handleTriggerPreImport: importHandlers.handleTriggerPreImport,
    handleTriggerManualPreImport: importHandlers.handleTriggerManualPreImport,
    handleConfirmImport: importHandlers.handleConfirmImport,
    handleSaveManualSession: importHandlers.handleSaveManualSession,
    handleDeleteLog,
    handleConfirmDeleteLog,
    handleExportCSV: backupActions.handleExportCSV,
    handlePrintReport: backupActions.handlePrintReport,
    handleManualCheckUpdate: governance.handleManualCheckUpdate,
    handleInstallUpdate: governance.handleInstallUpdate,
    handleRecheckHubAccess: governance.handleRecheckHubAccess,
    handleExportBackup: backupActions.handleExportBackup,
    handleImportBackup: backupActions.handleImportBackup
  };
}
