import { describe, it, expect } from 'vitest';
import { computeContentHash, computeLogsFingerprint } from '../src/utils/checksum.js';

describe('computeContentHash', () => {
  it('returns empty string for empty content', async () => {
    expect(await computeContentHash('')).toBe('');
    expect(await computeContentHash(null)).toBe('');
  });

  it('is deterministic for the same input', async () => {
    const a = await computeContentHash('some-log-content');
    const b = await computeContentHash('some-log-content');
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(0);
  });

  it('changes when content changes', async () => {
    const a = await computeContentHash('log-day-1');
    const b = await computeContentHash('log-day-1-edited');
    expect(a).not.toBe(b);
  });
});

describe('computeLogsFingerprint (canonical sorted hash)', () => {
  it('returns empty string for empty logs', async () => {
    expect(await computeLogsFingerprint({})).toBe('');
    expect(await computeLogsFingerprint(null)).toBe('');
  });

  it('is identical regardless of key insertion order (Rust HashMap safety)', async () => {
    const a = { '2026-09-10': 'aaa', '2026-09-11': 'bbb', '2026-09-12': 'ccc' };
    const b = { '2026-09-12': 'ccc', '2026-09-10': 'aaa', '2026-09-11': 'bbb' };
    expect(await computeLogsFingerprint(a)).toBe(await computeLogsFingerprint(b));
  });

  it('is stable across repeated calls (fast-path must hit)', async () => {
    const logs = { '2026-09-10': 'aaa', '2026-09-11': 'bbb' };
    const first = await computeLogsFingerprint(logs);
    // Simulate a fresh object rebuilt in different order, as Tauri would return it
    const rebuilt = {};
    for (const k of Object.keys(logs).reverse()) rebuilt[k] = logs[k];
    expect(await computeLogsFingerprint(rebuilt)).toBe(first);
  });

  it('changes when any session content changes', async () => {
    const base = { '2026-09-10': 'aaa', '2026-09-11': 'bbb' };
    const edited = { '2026-09-10': 'aaa', '2026-09-11': 'bbb-changed' };
    expect(await computeLogsFingerprint(base)).not.toBe(await computeLogsFingerprint(edited));
  });

  it('changes when a session is added or removed', async () => {
    const base = { '2026-09-10': 'aaa' };
    const added = { '2026-09-10': 'aaa', '2026-09-11': 'bbb' };
    expect(await computeLogsFingerprint(base)).not.toBe(await computeLogsFingerprint(added));
  });
});
