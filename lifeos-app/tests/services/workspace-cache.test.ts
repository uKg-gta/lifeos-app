import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultPreferences, defaultWorkspace } from '../../src/core/workspace';

const storage = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock('../../src/services/session-storage', () => ({
  cacheStorage: {
    getItem: async (key: string) => storage.values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.values.set(key, value);
    },
    removeItem: async (key: string) => {
      storage.values.delete(key);
    },
  },
}));
import { workspaceCache } from '../../src/services/workspace-cache';

afterEach(() => {
  storage.values.clear();
});

describe('workspace cache persistence', () => {
  it('roundtrips workspace extensions and keeps each account under a separate key', async () => {
    const snapshot = {
      workspace: {
        ...defaultWorkspace(),
        tasks: [
          {
            id: 1,
            _lifeosUpdatedAt: 1,
            title: 'Keep extension',
            date: 'none' as const,
            due: '',
            priority: 'Medium' as const,
            category: 'Personal',
            estimate: 0,
            status: 'todo' as const,
            customMetadata: { origin: 'older-client' },
          },
        ],
        _lifeosSync: {
          ...defaultWorkspace()._lifeosSync,
          tombstones: { ...defaultWorkspace()._lifeosSync.tombstones, tasks: { 'i:9': 77 } },
        },
      },
      preferences: { ...defaultPreferences(), customPreference: { retained: true } },
    };
    const record = {
      snapshot,
      baseSnapshot: snapshot,
      revision: 8,
      updatedAt: '2026-12-05T10:00:00.000Z',
      pending: true,
      cachedAt: 123,
    };
    await workspaceCache.save('account-one', record);
    const loaded = await workspaceCache.load('account-one');
    expect(loaded).toEqual(record);
    expect(loaded?.snapshot.workspace.tasks[0]).toMatchObject({
      customMetadata: { origin: 'older-client' },
    });
    expect(loaded?.snapshot.workspace._lifeosSync.tombstones.tasks?.['i:9']).toBe(77);
    expect(loaded?.snapshot.preferences).toMatchObject({ customPreference: { retained: true } });
    expect(await workspaceCache.load('account-two')).toBeNull();
  });

  it('returns null for malformed or structurally incomplete cache data', async () => {
    storage.values.set('lifeos:native:workspace:v1:broken', '{not-json');
    storage.values.set(
      'lifeos:native:workspace:v1:incomplete',
      JSON.stringify({ revision: 2, pending: true }),
    );
    expect(await workspaceCache.load('broken')).toBeNull();
    expect(await workspaceCache.load('incomplete')).toBeNull();
  });
});
