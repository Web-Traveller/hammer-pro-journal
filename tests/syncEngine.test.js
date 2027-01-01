/**
 * Sync-engine tests for the hash fast-path, delta-only R2 uploads,
 * cross-device tombstone propagation, un-delete convergence, the
 * follow-up pass for mid-sync imports, and multi-account isolation.
 *
 * Cloud (Supabase/R2) and disk layers are mocked; the real checksum
 * module is used so hash fixtures stay consistent with production.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  diskByAccount: {},
  tombstones: {},
  journals: {},
  markedDeleted: [],
  unmarkedDeleted: [],
  cloudSnapshots: {},
  rawLogsCloud: {},
  statsRows: [],
  uploads: [],
  snapshots: [],
  upserts: [],
  accountHashes: {},
}));

vi.mock('../src/services/storageService.js', () => ({
  retrieveAllLogs: vi.fn(async (accountId = 'default') => ({
    ...(mocks.diskByAccount[accountId || 'default'] || {}),
  })),
  persistLog: vi.fn(async (date, content, accountId = 'default') => {
    const a = accountId || 'default';
    mocks.diskByAccount[a] = mocks.diskByAccount[a] || {};
    mocks.diskByAccount[a][date] = content;
    return true;
  }),
  loadJournalFromStorage: vi.fn(async (date, accountId) => mocks.journals[`${accountId}/${date}`] || ''),
  saveJournalToStorage: vi.fn(async () => true),
  loadScreenshotsFromStorage: vi.fn(async () => []),
  saveScreenshotsToStorage: vi.fn(async () => true),
  loadSettingsFromStorage: vi.fn(async () => ({})),
  getDeletedSessionsTombstones: vi.fn((accountId = 'default') => ({
    ...(mocks.tombstones[accountId || 'default'] || {}),
  })),
  markSessionAsDeleted: vi.fn((date, _prev, accountId = 'default') => {
    const a = accountId || 'default';
    mocks.tombstones[a] = mocks.tombstones[a] || {};
    mocks.tombstones[a][date] = { deletedAt: Date.now(), expiresAt: Date.now() + 14 * 864e5 };
    mocks.markedDeleted.push({ date, account: a });
  }),
  unmarkSessionAsDeleted: vi.fn((date, accountId = 'default') => {
    const a = accountId || 'default';
    if (mocks.tombstones[a]) delete mocks.tombstones[a][date];
    mocks.unmarkedDeleted.push({ date, account: a });
  }),
  retrieveAccountsConfig: vi.fn(async () => []),
  persistAccountsConfig: vi.fn(async () => true),
}));

vi.mock('../src/services/supabaseClient.js', () => ({
  supabase: {
    from: (table) => {
      const api = {
        _filters: {},
        select() { return api; },
        eq(col, val) { api._filters[col] = val; return api; },
        limit: async () => ({ error: null }),
        maybeSingle: async () => {
          if (table === 'user_accounts') {
            const h = mocks.accountHashes[api._filters.account_id];
            return { data: h ? { snapshot_hash: h } : null, error: null };
          }
          return { data: null, error: null };
        },
        upsert: async (rows, opts) => {
          mocks.upserts.push({ table, rows, opts });
          return { error: null };
        },
        then(resolve) {
          const data = table === 'user_accounts' ? [] : mocks.statsRows;
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return api;
    },
  },
}));

vi.mock('../src/services/r2StorageService.js', () => ({
  uploadMasterSnapshot: vi.fn(),
  downloadMasterSnapshot: vi.fn(),
  uploadRawLogToCloud: vi.fn(),
  downloadRawLogFromCloud: vi.fn(),
  uploadScreenshotToCloud: vi.fn(async () => null),
  downloadScreenshotFromCloud: vi.fn(async () => null),
  listSessionScreenshotsFromCloud: vi.fn(async () => []),
}));

vi.mock('../src/parser.js', () => ({
  parseLogFile: () => ({
    pnl: 0, grossPnl: 0, netPnl: 0, fees: 0, winRate: 0, totalOrders: 0,
    roundTripShares: 0, avgHoldTime: 0, profitFactor: 0, stockBreakdown: [],
  }),
}));

import { executeTwoTierSync } from '../src/services/authService.js';
import * as r2 from '../src/services/r2StorageService.js';
import { computeContentHash, computeLogsFingerprint } from '../src/utils/checksum.js';

const D1 = '2026-09-10';
const D2 = '2026-09-11';

function stubProfile(profile = { id: 'user-1', canCloudSync: true, dailyImageLimit: 0 }) {
  const store = profile ? { hammer_user_profile: JSON.stringify(profile) } : {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i) => Object.keys(store)[i] || null,
  };
}

beforeEach(() => {
  mocks.diskByAccount = {};
  mocks.tombstones = {};
  mocks.journals = {};
  mocks.markedDeleted = [];
  mocks.unmarkedDeleted = [];
  mocks.cloudSnapshots = {};
  mocks.rawLogsCloud = {};
  mocks.statsRows = [];
  mocks.uploads = [];
  mocks.snapshots = [];
  mocks.upserts = [];
  mocks.accountHashes = {};
  stubProfile();

  r2.uploadMasterSnapshot.mockImplementation(async (userId, accountId, payload) => {
    mocks.snapshots.push({ userId, accountId, payload });
    return true;
  });
  r2.downloadMasterSnapshot.mockImplementation(async (_u, accountId) => mocks.cloudSnapshots[accountId] ?? null);
  r2.uploadRawLogToCloud.mockImplementation(async (_u, accountId, date) => {
    mocks.uploads.push({ account: accountId, date });
    return `r2/${accountId}/${date}.log`;
  });
  r2.downloadRawLogFromCloud.mockImplementation(
    async (_u, accountId, date) => mocks.rawLogsCloud[`${accountId}/${date}`] ?? null
  );
});

describe('hash fast-path', () => {
  it('skips all R2 work when local and remote fingerprints match', async () => {
    mocks.diskByAccount.default = { [D1]: 'log-one' };
    mocks.accountHashes.default = await computeLogsFingerprint(mocks.diskByAccount.default);

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(res.success).toBe(true);
    expect(res.skippedR2).toBe(true);
    expect(r2.uploadRawLogToCloud).not.toHaveBeenCalled();
    expect(r2.uploadMasterSnapshot).not.toHaveBeenCalled();
    expect(res.syncedLogs).toEqual({ [D1]: 'log-one' });
  });

  it('runs a full sync when content changed (hash mismatch)', async () => {
    mocks.diskByAccount.default = { [D1]: 'log-one-CHANGED' };
    mocks.accountHashes.default = 'stale-hash';
    mocks.cloudSnapshots.default = { sessions: {} };

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(res.success).toBe(true);
    expect(res.skippedR2).toBeUndefined();
    expect(mocks.uploads).toEqual([{ account: 'default', date: D1 }]);
    expect(mocks.snapshots).toHaveLength(1);
  });

  it('forces a full push with skipFastPath even when hashes match (media-only changes)', async () => {
    mocks.diskByAccount.default = { [D1]: 'log-one' };
    mocks.accountHashes.default = await computeLogsFingerprint(mocks.diskByAccount.default);
    mocks.cloudSnapshots.default = { sessions: {} }; // legacy snapshot without contentHash

    const res = await executeTwoTierSync({}, { force: true, skipFastPath: true }, 'default');

    expect(res.success).toBe(true);
    expect(res.skippedR2).toBeUndefined();
    expect(mocks.uploads).toEqual([{ account: 'default', date: D1 }]);
  });

  it('throttles rapid repeat syncs without force', async () => {
    mocks.diskByAccount.default = { [D1]: 'log-one' };
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = { sessions: {} };

    // A completed run arms the 3s cooldown; the immediate next non-force run throttles
    await executeTwoTierSync({}, { force: true }, 'default');
    const second = await executeTwoTierSync({}, {}, 'default');
    expect(second.throttled).toBe(true);
    expect(second.success).toBe(true);
  });
});

describe('delta-only uploads', () => {
  it('reuses R2 keys for unchanged sessions and uploads only new ones', async () => {
    const h1 = await computeContentHash('log-one');
    mocks.diskByAccount.default = { [D1]: 'log-one', [D2]: 'log-two' };
    mocks.accountHashes.default = 'stale-hash';
    mocks.cloudSnapshots.default = {
      version: 'x', userId: 'user-1', accountId: 'default', updatedAt: new Date().toISOString(),
      sessions: {
        [D1]: { r2LogKey: 'r2/default/old.log', contentHash: h1, journalNote: '', screenshotsKeys: [] },
      },
    };

    await executeTwoTierSync({}, { force: true }, 'default');

    // Only the new session hits the network
    expect(mocks.uploads).toEqual([{ account: 'default', date: D2 }]);
    const snap = mocks.snapshots[0].payload;
    expect(snap.sessions[D1].r2LogKey).toBe('r2/default/old.log'); // reused
    expect(snap.sessions[D2].r2LogKey).toBe(`r2/default/${D2}.log`);
    expect(snap.sessions[D1].contentHash).toBe(h1); // stored for next delta
  });

  it('writes the deterministic fingerprint to user_accounts', async () => {
    mocks.diskByAccount.default = { [D1]: 'log-one' };
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = { sessions: {} };

    await executeTwoTierSync({}, { force: true }, 'default');

    const hashUpsert = mocks.upserts.find(
      (u) => u.table === 'user_accounts' && u.rows.account_id === 'default'
    );
    expect(hashUpsert).toBeDefined();
    expect(hashUpsert.rows.snapshot_hash).toBe(
      await computeLogsFingerprint({ [D1]: 'log-one' })
    );
  });
});

describe('cross-device tombstones', () => {
  it('applies remote deletions locally instead of re-uploading (no resurrection)', async () => {
    const DX = '2026-09-09';
    mocks.diskByAccount.default = { [D1]: 'log-one', [DX]: 'log-deleted-elsewhere' };
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = {
      sessions: { [D1]: { r2LogKey: 'k1', contentHash: await computeContentHash('log-one'), journalNote: '' } },
      deletedSessions: { [DX]: { deletedAt: Date.now() } },
    };

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(mocks.markedDeleted).toContainEqual({ date: DX, account: 'default' });
    expect(mocks.uploads.find((u) => u.date === DX)).toBeUndefined();
    expect(res.syncedLogs[DX]).toBeUndefined();
    expect(res.syncedLogs[D1]).toBe('log-one');
    // Deletion is retained in the pushed snapshot so other devices converge
    const snap = mocks.snapshots[mocks.snapshots.length - 1].payload;
    expect(snap.deletedSessions[DX]).toBeDefined();
    expect(snap.sessions[DX]).toBeUndefined();
  });

  it('restores a session re-imported on another device (guarded un-delete)', async () => {
    const D9 = '2026-09-08';
    const oldDelete = Date.now() - 60_000;
    mocks.tombstones.default = { [D9]: { deletedAt: oldDelete, expiresAt: Date.now() + 864e5 } };
    mocks.diskByAccount.default = {};
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = {
      updatedAt: new Date().toISOString(), // newer than the tombstone
      sessions: { [D9]: { r2LogKey: 'r2/default/D9.log', contentHash: await computeContentHash('log-nine'), journalNote: '' } },
      deletedSessions: {},
    };
    mocks.rawLogsCloud[`default/${D9}`] = 'log-nine';

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(mocks.unmarkedDeleted).toContainEqual({ date: D9, account: 'default' });
    expect(res.syncedLogs[D9]).toBe('log-nine');
  });

  it('does not un-delete from a stale snapshot older than the tombstone', async () => {
    const D9 = '2026-09-08';
    mocks.tombstones.default = { [D9]: { deletedAt: Date.now(), expiresAt: Date.now() + 864e5 } };
    mocks.diskByAccount.default = {};
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = {
      updatedAt: new Date(Date.now() - 3600_000).toISOString(), // older than tombstone
      sessions: { [D9]: { r2LogKey: 'r2/default/D9.log', contentHash: 'x', journalNote: '' } },
      deletedSessions: {},
    };

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(mocks.unmarkedDeleted).toHaveLength(0);
    expect(res.syncedLogs[D9]).toBeUndefined();
  });
});

describe('follow-up pass for mid-sync imports', () => {
  it('uploads sessions saved during the push loop and includes them in hash + snapshot', async () => {
    mocks.diskByAccount.default = { A: 'log-a' };
    mocks.accountHashes.default = 'stale';
    mocks.cloudSnapshots.default = { sessions: {} };

    // Simulate the user importing session B while the push loop is in flight
    let injected = false;
    r2.uploadRawLogToCloud.mockImplementation(async (_u, accountId, date) => {
      mocks.uploads.push({ account: accountId, date });
      if (!injected) {
        injected = true;
        mocks.diskByAccount.default.B = 'log-b';
      }
      return `r2/${accountId}/${date}.log`;
    });

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    expect(mocks.uploads).toEqual([
      { account: 'default', date: 'A' },
      { account: 'default', date: 'B' },
    ]);
    expect(res.syncedLogs).toEqual({ A: 'log-a', B: 'log-b' });
    expect(mocks.snapshots).toHaveLength(2); // main + follow-up
    const finalSnap = mocks.snapshots[1].payload;
    expect(Object.keys(finalSnap.sessions).sort()).toEqual(['A', 'B']);
    const hashUpsert = mocks.upserts.find(
      (u) => u.table === 'user_accounts' && u.rows.account_id === 'default'
    );
    expect(hashUpsert.rows.snapshot_hash).toBe(
      await computeLogsFingerprint({ A: 'log-a', B: 'log-b' })
    );
  });
});

describe('multi-account isolation', () => {
  it('syncs each account under its own namespace and fingerprint', async () => {
    mocks.diskByAccount.accA = { A1: 'log-a1' };
    mocks.diskByAccount.accB = { B1: 'log-b1' };
    mocks.accountHashes.accA = 'stale-a';
    mocks.accountHashes.accB = 'stale-b';
    mocks.cloudSnapshots.accA = { sessions: {} };
    mocks.cloudSnapshots.accB = { sessions: {} };

    await executeTwoTierSync({}, { force: true }, 'accA');
    await executeTwoTierSync({}, { force: true }, 'accB');

    expect(mocks.uploads).toEqual([
      { account: 'accA', date: 'A1' },
      { account: 'accB', date: 'B1' },
    ]);
    const hashA = mocks.upserts.find((u) => u.table === 'user_accounts' && u.rows.account_id === 'accA');
    const hashB = mocks.upserts.find((u) => u.table === 'user_accounts' && u.rows.account_id === 'accB');
    expect(hashA.rows.snapshot_hash).toBe(await computeLogsFingerprint({ A1: 'log-a1' }));
    expect(hashB.rows.snapshot_hash).toBe(await computeLogsFingerprint({ B1: 'log-b1' }));
    expect(hashA.rows.snapshot_hash).not.toBe(hashB.rows.snapshot_hash);
  });
});

describe('45-day cold archive summary tiering', () => {
  it('pulls summary numbers without downloading raw R2 logs for 45+ day old sessions', async () => {
    const hotDate = '2026-12-20';
    const coldDate = '2026-08-01'; // >45 days older than hotDate

    mocks.diskByAccount.default = {};
    mocks.accountHashes.default = 'stale';
    mocks.rawLogsCloud[`default/${hotDate}`] = 'hot-raw-log';
    mocks.rawLogsCloud[`default/${coldDate}`] = 'cold-raw-log-should-not-download';

    mocks.cloudSnapshots.default = {
      updatedAt: new Date().toISOString(),
      sessions: {
        [hotDate]: {
          pnl: 150, grossPnl: 160, netPnl: 150, fees: 10, winRate: 60, totalOrders: 10, roundTripShares: 1000,
          r2LogKey: `users/u/default/logs/${hotDate}.txt`, contentHash: await computeContentHash('hot-raw-log'),
        },
        [coldDate]: {
          pnl: 420.5, grossPnl: 440.5, netPnl: 420.5, fees: 20, winRate: 75, totalOrders: 16, roundTripShares: 2400,
          r2LogKey: `users/u/default/logs/${coldDate}.txt`, contentHash: 'cold-hash',
          stockBreakdown: [{ symbol: 'NVDA', pnl: 440.5, roundTripShares: 2400, tradesCount: 16, winRate: 75 }],
        },
      },
      deletedSessions: {},
    };

    const res = await executeTwoTierSync({}, { force: true }, 'default');

    // Hot session raw log downloaded; cold session raw log SKIPPED
    expect(r2.downloadRawLogFromCloud).toHaveBeenCalledWith('user-1', 'default', hotDate);
    expect(r2.downloadRawLogFromCloud).not.toHaveBeenCalledWith('user-1', 'default', coldDate);
    expect(res.syncedLogs[hotDate]).toBe('hot-raw-log');
    expect(res.syncedLogs[coldDate]).toBeUndefined();

    // Cold session summary raw numbers populated and preserved in pushed snapshot
    expect(res.syncedSummaries[coldDate]).toBeDefined();
    expect(res.syncedSummaries[coldDate].isSummaryOnly).toBe(true);
    expect(res.syncedSummaries[coldDate].grossPnl).toBe(440.5);
    expect(res.syncedSummaries[coldDate].netPnl).toBe(420.5);

    const pushedSnap = mocks.snapshots[mocks.snapshots.length - 1].payload;
    expect(pushedSnap.sessions[coldDate]).toBeDefined();
    expect(pushedSnap.sessions[coldDate].grossPnl).toBe(440.5);
  });
});
