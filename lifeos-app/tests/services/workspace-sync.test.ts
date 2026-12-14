import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Database } from '../../src/types/database';
import type { WorkspaceSnapshot } from '../../src/core/types';
import { defaultPreferences, defaultWorkspace } from '../../src/core/workspace';
import { WorkspaceSyncService } from '../../src/services/workspace-sync';
import type { WorkspaceCache, WorkspaceCacheRecord } from '../../src/services/workspace-cache';
import { useLifeOSStore } from '../../src/store/lifeos-store';

vi.mock('../../src/services/supabase', () => ({ supabase: {} }));
vi.mock('../../src/services/workspace-cache', () => ({
  workspaceCache: {
    load: async () => null,
    save: async () => undefined,
    clear: async () => undefined,
  },
}));

interface TestRow {
  data: {
    workspace: WorkspaceSnapshot['workspace'];
    preferences: WorkspaceSnapshot['preferences'];
  };
  updated_at: string;
  revision: number;
}

interface RpcArgs {
  p_data: unknown;
  p_expected_revision: number;
}

class MemoryCache implements WorkspaceCache {
  readonly records = new Map<string, WorkspaceCacheRecord>();
  async load(userId: string): Promise<WorkspaceCacheRecord | null> {
    return this.records.get(userId) ?? null;
  }
  async save(userId: string, record: WorkspaceCacheRecord): Promise<void> {
    this.records.set(userId, structuredClone(record));
  }
  async clear(userId: string): Promise<void> {
    this.records.delete(userId);
  }
}

function createHarness(initialRow: TestRow | null) {
  let row = initialRow ? structuredClone(initialRow) : null;
  const realtimeHandlers: ((payload: { new: unknown }) => void)[] = [];
  const calls: RpcArgs[] = [];
  let channelCount = 0;
  let rpcOverride: ((args: RpcArgs) => Promise<unknown>) | null = null;
  interface TestChannel {
    on: (
      event: string,
      filter: unknown,
      callback: (payload: { new: unknown }) => void,
    ) => TestChannel;
    subscribe: () => TestChannel;
  }
  const channel: TestChannel = {
    on: (_event: string, _filter: unknown, callback: (payload: { new: unknown }) => void) => {
      realtimeHandlers.push(callback);
      return channel;
    },
    subscribe: () => channel,
  };
  const fakeClient = {
    from: () => ({
      select: () => ({
        eq: (_column: string, _userId: string) => ({
          maybeSingle: async () => ({ data: row, error: null }),
        }),
      }),
    }),
    rpc: async (_name: string, args: RpcArgs) => {
      calls.push(structuredClone(args));
      if (rpcOverride) return rpcOverride(args);
      const nextRevision = (row?.revision ?? 0) + 1;
      row = {
        data: args.p_data as TestRow['data'],
        updated_at: new Date().toISOString(),
        revision: nextRevision,
      };
      return { data: [{ saved: true, new_revision: nextRevision }], error: null };
    },
    channel: () => {
      channelCount += 1;
      return channel;
    },
    removeChannel: async () => 'ok',
  } as unknown as SupabaseClient<Database>;
  return {
    client: fakeClient,
    calls,
    cache: new MemoryCache(),
    setRow(next: TestRow) {
      row = structuredClone(next);
    },
    getRow() {
      return row;
    },
    getChannelCount() {
      return channelCount;
    },
    emitRealtime(next: TestRow) {
      realtimeHandlers.at(-1)?.({ new: structuredClone(next) });
    },
    emitRealtimeAt(index: number, next: TestRow) {
      realtimeHandlers[index]?.({ new: structuredClone(next) });
    },
    setRpcOverride(handler: ((args: RpcArgs) => Promise<unknown>) | null) {
      rpcOverride = handler;
    },
  };
}

const testUser = { id: 'test-user-1', email: 'lifeos-test@example.com' } as unknown as User;
const task = (id: number, title: string) => ({
  id,
  _lifeosUpdatedAt: 100,
  title,
  date: 'none' as const,
  due: '',
  priority: 'Medium' as const,
  category: 'Personal',
  estimate: 0,
  status: 'todo' as const,
});
const snapshot = (tasks: ReturnType<typeof task>[]): WorkspaceSnapshot => ({
  workspace: { ...defaultWorkspace(), tasks },
  preferences: defaultPreferences(),
});
const remoteRow = (tasks: ReturnType<typeof task>[], revision: number): TestRow => ({
  data: { workspace: snapshot(tasks).workspace, preferences: defaultPreferences() },
  updated_at: `2026-12-05T10:00:${String(revision).padStart(2, '0')}.000Z`,
  revision,
});

afterEach(() => {
  vi.useRealTimers();
  useLifeOSStore.getState().resetSignedOut();
});

describe('WorkspaceSyncService', () => {
  it('preserves a cache whose revision is newer than the fetched remote row', async () => {
    const harness = createHarness(remoteRow([task(1, 'Old remote')], 4));
    const cachedSnapshot = snapshot([task(1, 'Newer local cache')]);
    harness.cache.records.set(testUser.id, {
      snapshot: cachedSnapshot,
      baseSnapshot: snapshot([task(1, 'Earlier base')]),
      revision: 5,
      updatedAt: '2026-12-05T10:00:05.000Z',
      pending: false,
      cachedAt: Date.now(),
    });
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    expect(harness.calls).toHaveLength(0);
    expect(useLifeOSStore.getState().workspace.tasks[0]?.title).toBe('Newer local cache');
    expect(useLifeOSStore.getState().syncStatus).toBe('error');
    await service.deactivate();
  });

  it('ignores a queued Realtime callback from a previous account after an account switch', async () => {
    const harness = createHarness(remoteRow([task(1, 'Account one')], 5));
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    const secondUser = { id: 'test-user-2', email: 'lifeos-test-2@example.com' } as unknown as User;

    await service.activate(testUser);
    await service.activate(secondUser);
    expect(useLifeOSStore.getState().workspace.tasks[0]?.title).toBe('Account one');

    harness.emitRealtimeAt(0, remoteRow([task(1, 'Leaked from account one')], 6));
    expect(useLifeOSStore.getState().user?.id).toBe(secondUser.id);
    expect(useLifeOSStore.getState().workspace.tasks[0]?.title).toBe('Account one');
    await service.deactivate();
  });

  it('does not roll the base revision backwards when a newer Realtime row beats an RPC acknowledgement', async () => {
    const harness = createHarness(remoteRow([task(1, 'Base')], 5));
    let resolveFirst: ((value: unknown) => void) | undefined;
    harness.setRpcOverride(async (args) => {
      if (harness.calls.length === 1) {
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      }
      const expected = args.p_expected_revision;
      const nextRevision = expected + 1;
      harness.setRow({
        data: args.p_data as TestRow['data'],
        updated_at: '2026-12-05T10:01:00.000Z',
        revision: nextRevision,
      });
      return { data: [{ saved: true, new_revision: nextRevision }], error: null };
    });

    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    await service.setOnline(false);
    await service.updateWorkspace((workspace) => {
      workspace.tasks.push(task(2, 'Phone-only add'));
    });
    const reconnect = service.setOnline(true);
    await vi.waitFor(() => expect(harness.calls).toHaveLength(1));

    const newerRemote = remoteRow([task(1, 'Base'), task(3, 'Laptop-only add')], 7);
    harness.setRow(newerRemote);
    harness.emitRealtime(newerRemote);
    resolveFirst?.({ data: [{ saved: true, new_revision: 6 }], error: null });

    await expect(reconnect).resolves.toBeUndefined();
    await expect(service.flushCloud()).resolves.toBe(true);
    expect(harness.calls.length).toBeGreaterThanOrEqual(2);
    expect(harness.calls[1]?.p_expected_revision).toBe(7);
    const savedWorkspace = (harness.calls[1]?.p_data as TestRow['data']).workspace;
    expect(savedWorkspace.tasks.map((item) => item.id).sort()).toEqual([1, 2, 3]);
    expect(harness.getRow()?.revision).toBe(8);
    await service.deactivate();
  });

  it('keeps cached workspaces isolated by account when switching between two users', async () => {
    const harness = createHarness(remoteRow([], 1));
    const secondUser = { id: 'test-user-2', email: 'lifeos-test-2@example.com' } as unknown as User;
    harness.cache.records.set(testUser.id, {
      snapshot: snapshot([task(11, 'User one private task')]),
      baseSnapshot: snapshot([]),
      revision: 2,
      updatedAt: '2026-12-05T10:00:02.000Z',
      pending: false,
      cachedAt: Date.now(),
    });
    harness.cache.records.set(secondUser.id, {
      snapshot: snapshot([task(22, 'User two private task')]),
      baseSnapshot: snapshot([]),
      revision: 3,
      updatedAt: '2026-12-05T10:00:03.000Z',
      pending: false,
      cachedAt: Date.now(),
    });
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    expect(useLifeOSStore.getState().workspace.tasks.map((item) => item.id)).toEqual([11]);
    await service.activate(secondUser);
    expect(useLifeOSStore.getState().user?.id).toBe(secondUser.id);
    expect(useLifeOSStore.getState().workspace.tasks.map((item) => item.id)).toEqual([22]);
    expect((await harness.cache.load(testUser.id))?.snapshot.workspace.tasks[0]?.id).toBe(11);
    expect((await harness.cache.load(secondUser.id))?.snapshot.workspace.tasks[0]?.id).toBe(22);
    await service.deactivate();
  });

  it('persists deletion tombstones through cache hydration, remote merge and cloud save', async () => {
    const base = snapshot([task(1, 'Deleted on this device')]);
    const local = snapshot([]);
    local.workspace._lifeosSync.tombstones.tasks = { 'i:1': 200 };
    const harness = createHarness(remoteRow([task(1, 'Older remote copy')], 5));
    harness.cache.records.set(testUser.id, {
      snapshot: local,
      baseSnapshot: base,
      revision: 5,
      updatedAt: '2026-12-05T10:00:05.000Z',
      pending: true,
      cachedAt: Date.now(),
    });
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    expect(harness.getRow()?.data.workspace.tasks).toEqual([]);
    expect(harness.getRow()?.data.workspace._lifeosSync.tombstones.tasks?.['i:1']).toBe(200);
    expect(
      (await harness.cache.load(testUser.id))?.snapshot.workspace._lifeosSync.tombstones.tasks?.[
        'i:1'
      ],
    ).toBe(200);
    await service.deactivate();
  });

  it('reloads a conflicting remote revision and retries with both devices’ independent additions', async () => {
    const harness = createHarness(remoteRow([task(1, 'Shared base')], 4));
    harness.setRpcOverride(async (args) => {
      if (harness.calls.length === 1) {
        harness.setRow(remoteRow([task(1, 'Shared base'), task(3, 'Laptop addition')], 5));
        return { data: [{ saved: false, new_revision: null }], error: null };
      }
      const nextRevision = (harness.getRow()?.revision ?? 0) + 1;
      harness.setRow({
        data: args.p_data as TestRow['data'],
        updated_at: '2026-12-05T10:02:00.000Z',
        revision: nextRevision,
      });
      return { data: [{ saved: true, new_revision: nextRevision }], error: null };
    });

    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    await service.updateWorkspace((workspace) => {
      workspace.tasks.push(task(2, 'Phone addition'));
    });
    await expect(service.flushCloud()).resolves.toBe(true);
    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[1]?.p_expected_revision).toBe(5);
    const saved = (harness.calls[1]?.p_data as TestRow['data']).workspace;
    expect(saved.tasks.map((item) => item.id).sort()).toEqual([1, 2, 3]);
    expect(harness.getRow()?.revision).toBe(6);
    await service.deactivate();
  });

  it('retains failed offline writes in the per-user queue and flushes them after reconnect', async () => {
    const harness = createHarness(remoteRow([task(1, 'Base')], 2));
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    await service.setOnline(false);
    await service.updateWorkspace((workspace) => {
      workspace.tasks.push(task(2, 'Queued while offline'));
    });
    expect((await harness.cache.load(testUser.id))?.pending).toBe(true);
    expect(await service.flushCloud()).toBe(false);
    harness.setRpcOverride(async () => ({
      data: null,
      error: new Error('temporary network failure'),
    }));
    await service.setOnline(true);
    expect((await harness.cache.load(testUser.id))?.pending).toBe(true);
    expect(harness.getRow()?.data.workspace.tasks.map((item) => item.id)).toEqual([1]);
    harness.setRpcOverride(null);
    await service.setOnline(true);
    expect(
      harness
        .getRow()
        ?.data.workspace.tasks.map((item) => item.id)
        .sort(),
    ).toEqual([1, 2]);
    expect((await harness.cache.load(testUser.id))?.pending).toBe(false);
    await service.deactivate();
  });

  it('refreshes lastSyncedAt on manual syncNow even when remote revision is unchanged', async () => {
    const harness = createHarness(remoteRow([task(1, 'Synced task')], 4));
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    useLifeOSStore.getState().setSync('synced', 'Old timestamp', 1000);

    await service.syncNow();
    expect(useLifeOSStore.getState().syncStatus).toBe('synced');
    expect(useLifeOSStore.getState().lastSyncedAt).toBeGreaterThan(1000);
    await service.deactivate();
  });

  it('flushes debounced edits immediately when the app moves to the background', async () => {
    vi.useFakeTimers();
    const harness = createHarness(remoteRow([task(1, 'Base')], 2));
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);

    await service.updateWorkspace((workspace) => {
      workspace.tasks.push(task(2, 'Added right before background'));
    });
    expect(harness.calls).toHaveLength(0);

    await service.handleAppBackground();
    expect(harness.calls).toHaveLength(1);
    expect(
      harness
        .getRow()
        ?.data.workspace.tasks.map((item) => item.id)
        .sort(),
    ).toEqual([1, 2]);
    await service.deactivate();
  });

  it('resubscribes Realtime and pulls remote updates on app resume', async () => {
    const harness = createHarness(remoteRow([task(1, 'Initial')], 3));
    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    const channelsBefore = harness.getChannelCount();

    harness.setRow(remoteRow([task(1, 'Initial'), task(9, 'Added on web while sleeping')], 4));
    await service.handleAppResume();

    expect(harness.getChannelCount()).toBe(channelsBefore + 1);
    expect(
      useLifeOSStore
        .getState()
        .workspace.tasks.map((item) => item.id)
        .sort(),
    ).toEqual([1, 9]);
    await service.deactivate();
  });

  it('automatically retries a transient cloud save failure with backoff', async () => {
    vi.useFakeTimers();
    const harness = createHarness(remoteRow([task(1, 'Base')], 2));
    let shouldFail = true;
    harness.setRpcOverride(async (args) => {
      if (shouldFail) {
        return { data: null, error: new Error('flaky mobile data') };
      }
      const nextRevision = (harness.getRow()?.revision ?? 0) + 1;
      harness.setRow({
        data: args.p_data as TestRow['data'],
        updated_at: new Date().toISOString(),
        revision: nextRevision,
      });
      return { data: [{ saved: true, new_revision: nextRevision }], error: null };
    });

    const service = new WorkspaceSyncService(harness.client, harness.cache);
    await service.activate(testUser);
    await service.updateWorkspace((workspace) => {
      workspace.tasks.push(task(5, 'Retry me'));
    });
    await service.flushCloud();
    expect(useLifeOSStore.getState().syncStatus).toBe('error');
    expect(harness.calls).toHaveLength(1);

    shouldFail = false;
    await vi.advanceTimersByTimeAsync(2100);
    expect(harness.calls).toHaveLength(2);
    expect(useLifeOSStore.getState().syncStatus).toBe('synced');
    expect(
      harness
        .getRow()
        ?.data.workspace.tasks.map((item) => item.id)
        .sort(),
    ).toEqual([1, 5]);
    await service.deactivate();
  });
});
