/**
 * StorageService - Defensive Unified Persistence Layer
 * Integrates Tauri File System, IndexedDB (Screenshots), LocalStorage (Metadata),
 * Export/Restore, and Two-Tier Cross-Device Sync (Supabase & Cloud Storage).
 */

import {
  idbSaveScreenshot,
  idbLoadScreenshots,
  idbDeleteScreenshot,
  idbDeleteSessionScreenshots,
  idbLoadSummaries,
  idbSaveSummaries
} from './indexedDbService.js';
import { APP_VERSION } from '../version.js';

export function isTauriEnvironment() {
  return typeof window !== 'undefined' && (window.__TAURI_INTERNALS__ !== undefined || window.__TAURI__ !== undefined);
}

export async function safeTauriInvoke(cmd, args = {}) {
  if (isTauriEnvironment()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke(cmd, args);
    } catch (e) {
      console.warn(`Tauri invoke '${cmd}' failed, falling back gracefully:`, e);
    }
  }
  return null;
}

/**
 * Automated Session Revision Backup Engine
 * Whenever a log file or session is edited or overwritten, creates an automatic
 * timestamped revision backup on Tauri disk (logs/revisions) or safe trimmed fallback in web,
 * and purges revisions older than 14 days to preserve disk & quota.
 */
export async function saveLogRevisionBackup(date, previousContent, accountId = 'default') {
  if (!date || !previousContent || typeof previousContent !== 'string') return;
  const cleanDate = date.trim();
  const timestamp = Date.now();

  // In desktop Tauri, write directly to logs/revisions on disk
  if (isTauriEnvironment()) {
    try {
      await safeTauriInvoke("save_log_revision", {
        date: cleanDate,
        content: previousContent,
        accountId,
        timestamp
      });
      console.log(`[Revision System] Saved disk revision for ${cleanDate} (${accountId})`);
      return;
    } catch (e) {
      console.warn("[Revision System] Tauri save_log_revision fallback:", e);
    }
  }

  // Fallback for non-Tauri / Web preview: Avoid QuotaExceededError by capping size (< 50KB)
  const revKey = `trading_log_rev_${cleanDate}_${timestamp}`;
  try {
    if (previousContent.length < 50000) {
      localStorage.setItem(revKey, previousContent);
    }
  } catch (e) {
    console.warn("[Revision System] Backup save warning:", e);
  }
}

export async function cleanExpiredBackupRevisions(maxDays = 14, accountId = 'default') {
  if (isTauriEnvironment()) {
    try {
      const purged = await safeTauriInvoke("clean_log_revisions", {
        accountId,
        maxAgeDays: maxDays
      });
      if (purged) {
        console.log(`[Revision System] Purged ${purged} disk revisions older than ${maxDays} days.`);
      }
    } catch (e) {
      console.warn("[Revision System] Tauri clean_log_revisions fallback:", e);
    }
  }

  try {
    const maxAgeMs = maxDays * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const keysToRemove = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('trading_log_rev_') || key.startsWith('trading_log_deleted_archived_'))) {
        const parts = key.split('_');
        const tsStr = parts[parts.length - 1];
        const ts = parseInt(tsStr, 10);
        if (!isNaN(ts) && (now - ts > maxAgeMs)) {
          keysToRemove.push(key);
        }
      }
    }

    keysToRemove.forEach(k => localStorage.removeItem(k));
    if (keysToRemove.length > 0) {
      console.log(`[Revision System] Purged ${keysToRemove.length} expired localStorage revision backups.`);
    }
  } catch (e) {
    console.warn("[Revision System] Auto-purge error:", e);
  }
}

const DELETED_SESSIONS_STORAGE_KEY = 'hammer_deleted_sessions_v1';

/**
 * Loads all tombstones grouped by account: { [accountId]: { [dateStr]: { deletedAt, expiresAt } } }
 * Automatically migrates legacy flat structures.
 */
export function getAllDeletedSessionsTombstones() {
  try {
    const raw = localStorage.getItem(DELETED_SESSIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const now = Date.now();
    const active = {};

    // Check if legacy flat structure: { "2026-03-01": { expiresAt, ... } }
    const firstKey = Object.keys(parsed)[0];
    const isLegacyFlat = firstKey && parsed[firstKey] && typeof parsed[firstKey].expiresAt === 'number';

    if (isLegacyFlat) {
      active['default'] = {};
      for (const [date, info] of Object.entries(parsed)) {
        if (info && info.expiresAt && info.expiresAt > now) {
          active['default'][date] = info;
        }
      }
    } else {
      for (const [accId, datesMap] of Object.entries(parsed)) {
        if (datesMap && typeof datesMap === 'object') {
          active[accId] = {};
          for (const [date, info] of Object.entries(datesMap)) {
            if (info && info.expiresAt && info.expiresAt > now) {
              active[accId][date] = info;
            }
          }
        }
      }
    }

    localStorage.setItem(DELETED_SESSIONS_STORAGE_KEY, JSON.stringify(active));
    return active;
  } catch (e) {
    return {};
  }
}

/**
 * Get active tombstones strictly for a specific account: { [dateStr]: { deletedAt, expiresAt } }
 */
export function getDeletedSessionsTombstones(accountId = 'default') {
  const safeAccountId = accountId || 'default';
  const allTombstones = getAllDeletedSessionsTombstones();
  return allTombstones[safeAccountId] || {};
}

/**
 * Mark session as deleted under a specific account
 */
export function markSessionAsDeleted(date, previousContent = null, accountId = 'default') {
  if (!date) return;
  const cleanDate = date.trim();
  const safeAccountId = accountId || 'default';
  const now = Date.now();
  const expiresAt = now + 14 * 24 * 60 * 60 * 1000; // 14 days retention

  const allTombstones = getAllDeletedSessionsTombstones();
  if (!allTombstones[safeAccountId]) {
    allTombstones[safeAccountId] = {};
  }
  allTombstones[safeAccountId][cleanDate] = {
    deletedAt: now,
    expiresAt
  };

  try {
    localStorage.setItem(DELETED_SESSIONS_STORAGE_KEY, JSON.stringify(allTombstones));
    if (previousContent) {
      saveLogRevisionBackup(cleanDate, previousContent, safeAccountId);
    }
  } catch (e) {
    console.warn("Error marking session as deleted tombstone:", e);
  }
}

/**
 * Unmark session as deleted when re-imported or re-saved
 */
export function unmarkSessionAsDeleted(date, accountId = 'default') {
  if (!date) return;
  const cleanDate = date.trim();
  const safeAccountId = accountId || 'default';
  const allTombstones = getAllDeletedSessionsTombstones();
  if (allTombstones[safeAccountId] && allTombstones[safeAccountId][cleanDate]) {
    delete allTombstones[safeAccountId][cleanDate];
    localStorage.setItem(DELETED_SESSIONS_STORAGE_KEY, JSON.stringify(allTombstones));
  }
}

export function getAccountLogKey(date, accountId = 'default') {
  const cleanDate = (date || '').trim();
  if (!accountId || accountId === 'default') {
    return `trading_log_${cleanDate}`;
  }
  return `trading_log_${accountId}_${cleanDate}`;
}

export function getAccountJournalKey(date, accountId = 'default') {
  const cleanDate = (date || '').trim();
  if (!accountId || accountId === 'default') {
    return `trading_journal_${cleanDate}`;
  }
  return `trading_journal_${accountId}_${cleanDate}`;
}

/**
 * Defensive Save Log - Writes to disk in Tauri and mirrors to localStorage with account namespacing
 */
export async function persistLog(date, content, accountId = 'default') {
  if (!date || typeof content !== 'string') {
    throw new Error("Invalid log data: date and content are required.");
  }

  const cleanDate = date.trim();
  const safeAccountId = accountId || 'default';
  const logKey = getAccountLogKey(cleanDate, safeAccountId);
  unmarkSessionAsDeleted(cleanDate, safeAccountId);

  // If an existing log exists and is being edited, save a revision backup first
  try {
    const existing = localStorage.getItem(logKey);
    if (existing && existing !== content) {
      await saveLogRevisionBackup(cleanDate, existing, safeAccountId);
    }
  } catch (e) { }

  const tauriRes = await safeTauriInvoke("save_log", { date: cleanDate, content, accountId: safeAccountId });

  try {
    localStorage.setItem(logKey, content);
  } catch (e) {
    console.warn("LocalStorage backup quota warning:", e);
  }
  return tauriRes !== null;
}

/**
 * Defensive Load All Logs for specific account
 */
export async function retrieveAllLogs(accountId = 'default') {
  let logs = {};
  const safeAccountId = accountId || 'default';
  if (isTauriEnvironment()) {
    try {
      const result = await safeTauriInvoke("load_all_logs", { accountId: safeAccountId });
      if (result && typeof result === 'object' && Object.keys(result).length > 0) {
        logs = result;
      }
    } catch (e) {
      console.error("Failed to load logs from Tauri FS:", e);
    }
  }

  // Fallback / merge with LocalStorage by matching account prefix
  try {
    const isDefault = !safeAccountId || safeAccountId === 'default';
    const prefix = isDefault ? 'trading_log_' : `trading_log_${safeAccountId}_`;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (isDefault) {
        // Main Account: starts with trading_log_ but NOT sub-accounts (trading_log_acc_), revisions or tombstones
        if (key.startsWith('trading_log_') && !key.startsWith('trading_log_acc_') && !key.startsWith('trading_log_rev_') && !key.startsWith('trading_log_deleted_')) {
          const date = key.slice(12);
          if (date && !logs[date]) {
            logs[date] = localStorage.getItem(key);
          }
        }
      } else {
        // Sub-Account (e.g. Premarket): starts with trading_log_acc_...
        if (key.startsWith(prefix)) {
          const date = key.slice(prefix.length);
          if (date && !logs[date]) {
            logs[date] = localStorage.getItem(key);
          }
        }
      }
    }
  } catch (e) {
    console.error("LocalStorage read error:", e);
  }

  // Enforce account-scoped 14-day deleted tombstones
  const tombstones = getDeletedSessionsTombstones(safeAccountId);
  for (const deletedDate of Object.keys(tombstones)) {
    delete logs[deletedDate];
  }

  return logs;
}

/**
 * Fast Boot: List available session dates for an account without reading all raw log files.
 */
export async function listLogDatesFromStorage(accountId = 'default') {
  const safeAccountId = accountId || 'default';
  const dateSet = new Set();

  if (isTauriEnvironment()) {
    try {
      const result = await safeTauriInvoke("list_log_dates", { accountId: safeAccountId });
      if (Array.isArray(result)) {
        result.forEach(d => { if (d) dateSet.add(d); });
      }
    } catch (e) {
      console.warn("Failed to list log dates from Tauri FS:", e);
    }
  }

  try {
    const isDefault = !safeAccountId || safeAccountId === 'default';
    const prefix = isDefault ? 'trading_log_' : `trading_log_${safeAccountId}_`;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (isDefault) {
        if (key.startsWith('trading_log_') && !key.startsWith('trading_log_acc_') && !key.startsWith('trading_log_rev_') && !key.startsWith('trading_log_deleted_')) {
          const date = key.slice(12);
          if (date) dateSet.add(date);
        }
      } else if (key.startsWith(prefix)) {
        const date = key.slice(prefix.length);
        if (date) dateSet.add(date);
      }
    }
  } catch (e) { }

  const tombstones = getDeletedSessionsTombstones(safeAccountId);
  for (const deletedDate of Object.keys(tombstones)) {
    dateSet.delete(deletedDate);
  }

  return Array.from(dateSet).sort().reverse();
}

/**
 * Fast On-Demand Load: Load a single session's raw log text from disk or localStorage.
 */
export async function loadSingleLogFromStorage(date, accountId = 'default') {
  if (!date) return null;
  const cleanDate = date.trim();
  const safeAccountId = accountId || 'default';

  const tombstones = getDeletedSessionsTombstones(safeAccountId);
  if (tombstones[cleanDate]) return null;

  if (isTauriEnvironment()) {
    try {
      const content = await safeTauriInvoke("load_single_log", { date: cleanDate, accountId: safeAccountId });
      if (typeof content === 'string' && content.length > 0) {
        return content;
      }
    } catch (e) {
      console.warn(`Failed to load single log ${cleanDate} from Tauri FS:`, e);
    }
  }

  try {
    const logKey = getAccountLogKey(cleanDate, safeAccountId);
    return localStorage.getItem(logKey);
  } catch (e) {
    return null;
  }
}

/**
 * Per-Account Pre-Computed Daily Summaries Persistence (Tauri disk + IndexedDB + LocalStorage)
 */
export async function loadSummariesFromStorage(accountId = 'default') {
  const safeAccountId = accountId || 'default';
  let summaries = null;

  if (isTauriEnvironment()) {
    try {
      const raw = await safeTauriInvoke("load_summaries", { accountId: safeAccountId });
      if (raw && typeof raw === 'string' && raw.trim().startsWith('{')) {
        summaries = JSON.parse(raw);
      }
    } catch (e) {
      console.warn("Failed to load summaries from Tauri FS:", e);
    }
  }

  if (!summaries) {
    const idb = await idbLoadSummaries(safeAccountId);
    if (idb && typeof idb === 'object') {
      summaries = idb;
    }
  }

  if (!summaries) {
    try {
      const raw = localStorage.getItem(`hammer_summaries_${safeAccountId}`);
      if (raw) summaries = JSON.parse(raw);
    } catch (e) { }
  }

  const tombstones = getDeletedSessionsTombstones(safeAccountId);
  if (summaries && typeof summaries === 'object') {
    for (const deletedDate of Object.keys(tombstones)) {
      delete summaries[deletedDate];
    }
    return summaries;
  }
  return {};
}

export async function saveSummariesToStorage(summaries, accountId = 'default') {
  const safeAccountId = accountId || 'default';
  const payload = summaries && typeof summaries === 'object' ? summaries : {};
  const json = JSON.stringify(payload);

  if (isTauriEnvironment()) {
    await safeTauriInvoke("save_summaries", { jsonContent: json, accountId: safeAccountId });
  }

  await idbSaveSummaries(safeAccountId, payload);

  if (!isTauriEnvironment()) {
    try {
      if (json.length < 2_000_000) {
        localStorage.setItem(`hammer_summaries_${safeAccountId}`, json);
      }
    } catch (e) { }
  }
}

/**
 * Defensive Delete Log
 */
export async function removeLog(date, accountId = 'default') {
  if (!date) return;
  const cleanDate = date.trim();
  const safeAccountId = accountId || 'default';
  const logKey = getAccountLogKey(cleanDate, safeAccountId);
  const journalKey = getAccountJournalKey(cleanDate, safeAccountId);

  const previousContent = localStorage.getItem(logKey);
  markSessionAsDeleted(cleanDate, previousContent, safeAccountId);

  await safeTauriInvoke("delete_log", { date: cleanDate, accountId: safeAccountId });
  await idbDeleteSessionScreenshots(cleanDate, safeAccountId);

  try {
    localStorage.removeItem(logKey);
    localStorage.removeItem(journalKey);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(`trading_img_${cleanDate}_`) || key.startsWith(`trading_img_${safeAccountId}_${cleanDate}_`))) {
        localStorage.removeItem(key);
      }
    }
  } catch (e) {
    console.error("Storage delete cleanup error:", e);
  }
}

/**
 * High-Capacity Screenshot Persistence (Tauri Disk / IndexedDB)
 */
export async function loadScreenshotsFromStorage(date, accountId = 'default') {
  if (!date) return [];
  const cleanDate = date.trim();

  // 1. Try Tauri Disk Storage
  if (isTauriEnvironment()) {
    try {
      const result = await safeTauriInvoke("load_session_screenshots", { date: cleanDate, accountId });
      if (Array.isArray(result) && result.length > 0) {
        return result;
      }
    } catch (e) {
      console.warn("Tauri screenshot load fallback:", e);
    }
  }

  // 2. Try IndexedDB (account-scoped)
  const safeAccountId2 = (accountId || 'default');
  const idbImgs = await idbLoadScreenshots(cleanDate, safeAccountId2);
  if (idbImgs && idbImgs.length > 0) {
    return idbImgs;
  }

  // 3. Fallback to LocalStorage legacy
  try {
    const legacy = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(`trading_img_${cleanDate}_`)) {
        const filename = key.replace(`trading_img_${cleanDate}_`, '');
        legacy.push({ filename, dataUrl: localStorage.getItem(key) });
      }
    }
    return legacy;
  } catch (e) {
    return [];
  }
}

export async function saveScreenshotsToStorage(date, screenshots, accountId = 'default') {
  if (!date || !Array.isArray(screenshots)) return;
  const cleanDate = date.trim();

  for (const img of screenshots) {
    if (!img || !img.filename || !img.dataUrl) continue;

    // In Tauri, save directly to disk
    if (isTauriEnvironment()) {
      await safeTauriInvoke("save_screenshot", {
        date: cleanDate,
        filename: img.filename,
        dataUrl: img.dataUrl,
        accountId
      });
    }

    // Also persist in IndexedDB for resilience (account-scoped)
    await idbSaveScreenshot(cleanDate, img.filename, img.dataUrl, accountId);
  }
}

export async function deleteScreenshotFromStorage(date, filename, accountId = 'default') {
  if (!date || !filename) return;
  const cleanDate = date.trim();

  if (isTauriEnvironment()) {
    const finalName = filename.startsWith(`${cleanDate}_`) ? filename : `${cleanDate}_img_${filename}`;
    await safeTauriInvoke("delete_screenshot", { filename: finalName, accountId });
  }

  await idbDeleteScreenshot(cleanDate, filename, accountId);

  try {
    localStorage.removeItem(`trading_img_${cleanDate}_${filename}`);
  } catch (e) { }
}

/**
 * Journal Notes Persistence
 */
export async function loadJournalFromStorage(date, accountId = 'default') {
  if (!date) return '';
  try {
    const key = getAccountJournalKey(date, accountId);
    return localStorage.getItem(key) || '';
  } catch (e) {
    return '';
  }
}

export async function saveJournalToStorage(date, content, accountId = 'default') {
  if (!date) return;
  try {
    const key = getAccountJournalKey(date, accountId);
    localStorage.setItem(key, content || '');
  } catch (e) {
    console.error("Failed to save journal:", e);
  }
}

/**
 * Settings Persistence
 */
export async function loadSettingsFromStorage() {
  try {
    const raw = localStorage.getItem("trading_settings");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export async function saveSettingsToStorage(settings) {
  try {
    localStorage.setItem("trading_settings", JSON.stringify(settings));
  } catch (e) {
    console.error("Failed to save settings:", e);
  }
}

/**
 * Generate full backup snapshot
 */
export async function createFullBackupSnapshot(accountId = 'default') {
  const allLogs = await retrieveAllLogs(accountId);
  const journals = {};
  const screenshots = {};
  const settings = JSON.parse(localStorage.getItem("trading_settings") || "{}");

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    const expectedPrefix = (!accountId || accountId === 'default') ? 'trading_journal_' : `trading_journal_${accountId}_`;
    if (key.startsWith(expectedPrefix)) {
      journals[key] = localStorage.getItem(key);
    }
  }

  // Collect screenshots from IndexedDB and Tauri for the specified account
  const dates = Object.keys(allLogs);
  for (const d of dates) {
    const imgs = await loadScreenshotsFromStorage(d, accountId);
    if (imgs && imgs.length > 0) {
      screenshots[d] = imgs;
    }
  }

  return {
    version: APP_VERSION,
    accountId,
    exportedAt: new Date().toISOString(),
    logs: allLogs,
    journals,
    screenshots,
    settings
  };
}

/**
 * Validates and restores a full backup snapshot safely
 */
export async function restoreBackupSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new Error("Invalid backup file: snapshot must be a valid JSON object.");
  }
  if (!snapshot.logs || typeof snapshot.logs !== 'object') {
    throw new Error("Invalid backup file: missing trading logs.");
  }

  // Use the accountId baked into the snapshot — never default blindly to 'default'
  const restoreAccountId = snapshot.accountId || 'default';

  // Restore Logs into the correct account namespace
  for (const [date, content] of Object.entries(snapshot.logs)) {
    if (date && typeof content === 'string') {
      await persistLog(date, content, restoreAccountId);
    }
  }

  // Restore Journals (Safe namespace verification)
  if (snapshot.journals && typeof snapshot.journals === 'object') {
    for (const [k, v] of Object.entries(snapshot.journals)) {
      if (typeof k === 'string' && k.startsWith("trading_journal_") && typeof v === 'string') {
        localStorage.setItem(k, v);
      }
    }
  }

  // Restore Screenshots into the correct account namespace
  if (snapshot.screenshots && typeof snapshot.screenshots === 'object') {
    for (const [date, imgs] of Object.entries(snapshot.screenshots)) {
      if (date && Array.isArray(imgs)) {
        await saveScreenshotsToStorage(date, imgs, restoreAccountId);
      }
    }
  }

  // Restore Settings
  if (snapshot.settings && typeof snapshot.settings === 'object') {
    localStorage.setItem("trading_settings", JSON.stringify(snapshot.settings));
  }

  return true;
}

/**
 * Personal Google Drive Cloud Backup (Zero-Cost / BYOC)
 */
export async function uploadToGoogleDrive(accessToken, folderId, snapshotData) {
  if (!accessToken) throw new Error("Google OAuth Access Token is required.");

  const metadata = {
    name: `HammerPro_Backup_${new Date().toISOString().slice(0, 10)}.json`,
    mimeType: 'application/json'
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = '-------314159265358979323846';
  const delimiter = "\r\n--" + boundary + "\r\n";
  const closeDelim = "\r\n--" + boundary + "--";

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    JSON.stringify(snapshotData) +
    closeDelim;

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive upload failed (${res.status}): ${errText}`);
  }

  return await res.json();
}

/**
 * Persist Accounts list to Tauri disk and LocalStorage
 */
export async function persistAccountsConfig(accountsList) {
  if (!Array.isArray(accountsList)) return;
  const json = JSON.stringify(accountsList);
  try {
    localStorage.setItem('hammer_user_accounts', json);
  } catch (e) { }
  await safeTauriInvoke("save_accounts_config", { jsonContent: json });
}

/**
 * Retrieve Accounts list from Tauri disk or LocalStorage
 */
export async function retrieveAccountsConfig() {
  if (isTauriEnvironment()) {
    try {
      const raw = await safeTauriInvoke("load_accounts_config");
      if (raw && typeof raw === 'string' && raw.trim().startsWith('[')) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          try {
            localStorage.setItem('hammer_user_accounts', raw);
          } catch (e) { }
          return parsed;
        }
      }
    } catch (e) { }
  }

  try {
    const local = localStorage.getItem('hammer_user_accounts');
    if (local) {
      const parsed = JSON.parse(local);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) { }

  return null;
}

// Aliases
export const loadLogsFromStorage = retrieveAllLogs;
export const saveLogToStorage = persistLog;
export const deleteLogFromStorage = removeLog;

