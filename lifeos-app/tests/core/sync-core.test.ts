import { describe, expect, it } from 'vitest';
import {
  createRecordId,
  hasRevisionConflict,
  isStaleSaveAcknowledgement,
  mergeSnapshots,
  parseSaveResult,
  stampWorkspaceChanges,
} from '../../src/core/sync-core';
import { defaultPreferences, defaultWorkspace } from '../../src/core/workspace';
import type { SyncMeta } from '../../src/core/types';

const snapshot = (tasks: Record<string, unknown>[]) => ({
  workspace: { ...defaultWorkspace(), tasks },
  preferences: defaultPreferences(),
});

describe('LifeOS sync core parity', () => {
  it('creates numeric safe record IDs compatible with existing records', () => {
    const id = createRecordId(() => 0.314159);
    expect(Number.isSafeInteger(id)).toBe(true);
    expect(id).toBeGreaterThanOrEqual(1);
    expect(() => createRecordId(() => 1)).toThrow('Invalid record ID entropy');
  });

  it('parses PostgREST table responses and rejects malformed successful revisions', () => {
    expect(parseSaveResult([{ saved: true, new_revision: '8' }])).toEqual({
      saved: true,
      newRevision: 8,
    });
    expect(parseSaveResult({ saved: false, new_revision: null })).toEqual({
      saved: false,
      newRevision: null,
    });
    expect(() => parseSaveResult([])).toThrow('Unexpected workspace save response');
    expect(() => parseSaveResult({ saved: true, new_revision: '9007199254740992' })).toThrow(
      'invalid revision',
    );
  });

  it('detects revision mismatches and rejects delayed acknowledgements that would roll a revision backwards', () => {
    expect(hasRevisionConflict(4, 5)).toBe(true);
    expect(hasRevisionConflict('5', 5)).toBe(false);
    expect(isStaleSaveAcknowledgement(7, 6)).toBe(true);
    expect(isStaleSaveAcknowledgement(6, 6)).toBe(false);
    expect(isStaleSaveAcknowledgement(6, 7)).toBe(false);
  });

  it('keeps independent records created on two devices', () => {
    const base = snapshot([{ id: 1, title: 'Existing', _lifeosUpdatedAt: 10 }]);
    const local = snapshot([
      { id: 1, title: 'Existing', _lifeosUpdatedAt: 10 },
      { id: 2, title: 'Phone entry', _lifeosUpdatedAt: 20 },
    ]);
    const remote = snapshot([
      { id: 1, title: 'Existing', _lifeosUpdatedAt: 10 },
      { id: 3, title: 'Laptop entry', _lifeosUpdatedAt: 30 },
    ]);
    const merged = mergeSnapshots(base, local, remote);
    expect(merged.workspace.tasks.map((task) => task.id).sort()).toEqual([1, 2, 3]);
  });

  it('chooses the later timestamp when both devices edit the same record', () => {
    const base = snapshot([{ id: 1, title: 'Original', _lifeosUpdatedAt: 10 }]);
    const local = snapshot([{ id: 1, title: 'Phone edit', _lifeosUpdatedAt: 20 }]);
    const remote = snapshot([{ id: 1, title: 'Laptop edit', _lifeosUpdatedAt: 30 }]);
    expect(mergeSnapshots(base, local, remote).workspace.tasks[0]?.title).toBe('Laptop edit');
  });

  it('keeps a newer deletion tombstone instead of resurrecting an older edit', () => {
    const base = snapshot([{ id: 1, title: 'Remove me', _lifeosUpdatedAt: 10 }]);
    const local = snapshot([]);
    local.workspace._lifeosSync.tombstones.tasks = { 'i:1': 40 };
    const remote = snapshot([{ id: 1, title: 'Older edit', _lifeosUpdatedAt: 30 }]);
    expect(mergeSnapshots(base, local, remote).workspace.tasks).toEqual([]);
  });

  it('stamps record changes monotonically and records deletions', () => {
    type StampableWorkspace = { tasks: Record<string, unknown>[]; _lifeosSync: SyncMeta };
    const before: StampableWorkspace = {
      tasks: [{ id: 9, title: 'Old', _lifeosUpdatedAt: 100 }],
      _lifeosSync: defaultWorkspace()._lifeosSync,
    };
    const next: StampableWorkspace = {
      tasks: [{ id: 9, title: 'Edited' }],
      _lifeosSync: defaultWorkspace()._lifeosSync,
    };
    stampWorkspaceChanges(before, next, 50);
    expect(next.tasks[0]?._lifeosUpdatedAt).toBe(101);

    const deleted: StampableWorkspace = { tasks: [], _lifeosSync: next._lifeosSync };
    stampWorkspaceChanges(next, deleted, 50);
    expect(deleted._lifeosSync.tombstones.tasks?.['i:9']).toBe(102);
  });

  it('does not silently replace a newer remote snapshot with an older cached snapshot', () => {
    const base = snapshot([{ id: 1, title: 'Base', _lifeosUpdatedAt: 100 }]);
    const cachedLocal = snapshot([{ id: 1, title: 'Unsynced old cache', _lifeosUpdatedAt: 110 }]);
    const newerRemote = snapshot([{ id: 1, title: 'Newer remote', _lifeosUpdatedAt: 120 }]);
    const merged = mergeSnapshots(base, cachedLocal, newerRemote, {
      localFallbackTime: 110,
      remoteFallbackTime: 120,
    });
    expect(merged.workspace.tasks[0]?.title).toBe('Newer remote');
  });
});
