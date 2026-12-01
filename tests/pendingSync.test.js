// @vitest-environment jsdom
/**
 * Tests for the per-account deferred sync queue (Fix 4):
 * edits must sync under their owning account even across account switches,
 * media-only edits must bypass the hash fast-path, and flags must merge.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const hookMocks = vi.hoisted(() => ({
  accountId: 'default',
  profile: { id: 'user-1', canCloudSync: true },
  statsMap: {},
  screenshotArgs: null,
  importArgs: null,
}));

vi.mock('../src/hooks/useAccountState.js', () => ({
  useAccountState: () => ({
    accounts: [],
    activeAccountId: hookMocks.accountId,
    activeAccount: null,
    showAccountsModal: false,
    setShowAccountsModal: vi.fn(),
    handleSwitchAccount: vi.fn(),
    handleCreateAccount: vi.fn(),
    handleUpdateAccount: vi.fn(),
    handleDeleteAccount: vi.fn(),
  }),
}));

vi.mock('../src/hooks/useScreenshotHandlers.js', () => ({
  useScreenshotHandlers: (args) => {
    hookMocks.screenshotArgs = args;
    return {
      sessionScreenshots: [],
      setSessionScreenshots: vi.fn(),
      activeLightboxImg: null,
      setActiveLightboxImg: vi.fn(),
      handleInlineScreenshotSelect: vi.fn(),
      handleDeleteSessionScreenshot: vi.fn(),
    };
  },
}));

vi.mock('../src/hooks/useImportHandlers.js', () => ({
  useImportHandlers: (args) => {
    hookMocks.importArgs = args;
    return {
      selectedDate: '',
      setSelectedDate: vi.fn(),
      handleSelectImportDate: vi.fn(),
      isDateManuallyLockedRef: { current: false },
      pastedText: '',
      setPastedText: vi.fn(),
      pendingScreenshots: [],
      setPendingScreenshots: vi.fn(),
      showPreImportModal: false,
      setShowPreImportModal: vi.fn(),
      preImportReport: null,
      setPreImportReport: vi.fn(),
      showImportCalendar: false,
      setShowImportCalendar: vi.fn(),
      importPopYear: 2026,
      setImportPopYear: vi.fn(),
      importPopMonth: 0,
      setImportPopMonth: vi.fn(),
      importCalendarRef: { current: null },
      handlePasteChange: vi.fn(),
      handleFileSelect: vi.fn(),
      handleRemovePendingScreenshot: vi.fn(),
      handleTriggerPreImport: vi.fn(),
      handleTriggerManualPreImport: vi.fn(),
      handleConfirmImport: vi.fn(),
      handleSaveManualSession: vi.fn(),
    };
  },
}));

vi.mock('../src/hooks/useAnalyticsMemos.js', () => ({
  useAnalyticsMemos: () => ({
    dailyStatsMap: hookMocks.statsMap,
    overallAnalytics: null,
    singleSessionAnalytics: null,
    availableMonths: [],
    availableYears: [],
    filteredDashboardAnalytics: null,
    hourlyAnalytics: null,
    selectedStockPersonalHistory: null,
    globalECNAnalytics: null,
    heatmapData: [],
    getHeatmapDayColor: () => '',
  }),
}));

vi.mock('../src/services/authService.js', () => ({
  getActiveUserProfile: () => hookMocks.profile,
  subscribeSyncStatus: () => () => {},
  executeTwoTierSync: vi.fn(async () => ({ success: true })),
  refreshUserProfile: async () => null,
  fetchOnDemandSessionLog: async () => null,
  fetchOnDemandSessionScreenshots: async () => [],
  deleteSessionFromCloud: async () => {},
}));

vi.mock('../src/services/storageService.js', () => ({
  loadLogsFromStorage: async () => ({}),
  listLogDatesFromStorage: async () => [],
  loadSingleLogFromStorage: async () => null,
  loadSummariesFromStorage: async () => ({}),
  saveSummariesToStorage: async () => {},
  saveLogToStorage: async () => true,
  deleteLogFromStorage: async () => true,
  loadSettingsFromStorage: async () => null,
  saveSettingsToStorage: async () => true,
  loadJournalFromStorage: async () => '',
  loadScreenshotsFromStorage: async () => [],
  createFullBackupSnapshot: async () => ({}),
  restoreBackupSnapshot: async () => true,
  cleanExpiredBackupRevisions: () => {},
  getDeletedSessionsTombstones: () => ({}),
}));

vi.mock('../src/parser.js', () => ({
  formatTimeLabel: (x) => x,
  fetchStockMarketData: async () => null,
}));

vi.mock('../src/services/timeService.js', () => ({
  getTimezone: () => 'US_EASTERN',
  setTimezoneSetting: () => {},
}));

vi.mock('../src/services/versionService.js', () => ({
  checkAppVersionStatus: async () => null,
  checkAndApplySilentUpdate: async () => {},
}));

vi.mock('../src/services/licenseService.js', () => ({
  checkLicenseAndAccess: async () => null,
}));

vi.mock('../src/services/broadcastService.js', () => ({
  fetchActiveBroadcast: async () => null,
  dismissBroadcast: () => {},
}));

vi.mock('../src/version.js', () => ({
  APP_VERSION: '0.0.0-test',
  APP_FULL_NAME: 'Test Journal',
}));

import { renderHook, act } from '@testing-library/react';
import { useTradingState } from '../src/hooks/useTradingState.js';
import { executeTwoTierSync } from '../src/services/authService.js';

async function renderState() {
  let rendered;
  await act(async () => {
    rendered = renderHook(() => useTradingState());
  });
  executeTwoTierSync.mockClear(); // drop the mount-time startup sync
  return rendered;
}

beforeEach(() => {
  vi.useFakeTimers();
  hookMocks.accountId = 'default';
  hookMocks.profile = { id: 'user-1', canCloudSync: true };
  hookMocks.statsMap = {};
  hookMocks.screenshotArgs = null;
  hookMocks.importArgs = null;
  executeTwoTierSync.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('per-account deferred sync queue', () => {
  it('debounced push targets the account active when the edit happened, not after a switch', async () => {
    const { rerender } = await renderState();

    act(() => {
      hookMocks.importArgs.onQueueSync({ '2026-09-10': 'log' });
    });
    // User switches account before the 1.5s debounce fires (re-runs init sync for accB)
    hookMocks.accountId = 'accB';
    await act(async () => {
      rerender();
    });
    executeTwoTierSync.mockClear(); // drop the accB startup sync; debounce for default is still pending
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    expect(executeTwoTierSync).toHaveBeenCalledTimes(1);
    expect(executeTwoTierSync.mock.calls[0][2]).toBe('default');
  });

  it('keeps independent pending entries and timers per account', async () => {
    const { rerender } = await renderState();

    act(() => {
      hookMocks.importArgs.onQueueSync({}); // default, normal push
    });
    hookMocks.accountId = 'accB';
    await act(async () => {
      rerender();
    });
    executeTwoTierSync.mockClear(); // drop the accB startup sync
    act(() => {
      hookMocks.screenshotArgs.onQueueSync(null, { skipFastPath: true }); // accB, media push
    });
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    expect(executeTwoTierSync).toHaveBeenCalledTimes(2);
    const byAccount = Object.fromEntries(executeTwoTierSync.mock.calls.map((c) => [c[2], c[1]]));
    expect(byAccount.default).toEqual({});
    expect(byAccount.accB).toEqual({ skipFastPath: true });
  });

  it('merges skipFastPath across rapid re-queues on the same account (single push)', async () => {
    await renderState();

    act(() => {
      hookMocks.importArgs.onQueueSync({});
    });
    act(() => {
      hookMocks.screenshotArgs.onQueueSync(null, { skipFastPath: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    expect(executeTwoTierSync).toHaveBeenCalledTimes(1);
    expect(executeTwoTierSync.mock.calls[0][1]).toEqual({ skipFastPath: true });
    expect(executeTwoTierSync.mock.calls[0][2]).toBe('default');
  });

  it('clears the unsynced flag once the push succeeds', async () => {
    const { result } = await renderState();

    act(() => {
      hookMocks.importArgs.onQueueSync({});
    });
    expect(result.current.hasUnsyncedChanges).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });
    expect(result.current.hasUnsyncedChanges).toBe(false);
  });

  it('background interval retries a failed push under the owning account', async () => {
    const { rerender } = await renderState();

    // Debounce attempt fails -> entry stays pending
    executeTwoTierSync.mockImplementationOnce(async () => ({ success: false }));
    act(() => {
      hookMocks.importArgs.onQueueSync({});
    });
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });
    expect(executeTwoTierSync).toHaveBeenCalledTimes(1);

    // Switch account, then let the 60s interval elapse
    hookMocks.accountId = 'accB';
    await act(async () => {
      rerender();
    });
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });
    const defaultCalls = executeTwoTierSync.mock.calls.filter((c) => c[2] === 'default');
    expect(defaultCalls.length).toBe(2); // failed debounce + interval retry, both owning account
  });
});
