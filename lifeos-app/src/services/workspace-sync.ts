import type { RealtimeChannel, SupabaseClient, User } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import {
  isStaleSaveAcknowledgement,
  mergeSnapshots,
  parseSaveResult,
  stampPreferenceChanges,
  stampWorkspaceChanges,
} from '../core/sync-core';
import {
  defaultPreferences,
  defaultWorkspace,
  mergePreferences,
  normalizePreferences,
  normalizeWorkspace,
} from '../core/workspace';
import type { Preferences, Workspace, WorkspaceSnapshot } from '../core/types';
import { currentSnapshot, useLifeOSStore } from '../store/lifeos-store';
import { workspaceCache, type WorkspaceCache, type WorkspaceCacheRecord } from './workspace-cache';
import { supabase } from './supabase';

interface RemoteWorkspaceRow {
  data: { workspace?: unknown; preferences?: unknown };
  updated_at: string;
  revision: number;
}

const RETRY_DELAYS_MS = [2000, 5000, 15000, 30000, 60000] as const;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const timestampOf = (value: string | null | undefined): number => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};

function remoteSnapshot(row: RemoteWorkspaceRow): WorkspaceSnapshot {
  return {
    workspace: normalizeWorkspace(row.data.workspace ?? {}),
    preferences: mergePreferences(defaultPreferences(), row.data.preferences ?? {}),
  };
}

export class WorkspaceSyncService {
  private readonly supabase: SupabaseClient<Database>;
  private readonly cache: WorkspaceCache;
  private user: User | null = null;
  private baseSnapshot: WorkspaceSnapshot | null = null;
  private baseRevision = 0;
  private baseUpdatedAt: string | null = null;
  private lastLocalSnapshot: WorkspaceSnapshot | null = null;
  private debounceHandle: ReturnType<typeof setTimeout> | null = null;
  private retryHandle: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private channel: RealtimeChannel | null = null;
  private online = true;
  private dirty = false;
  private activePush: Promise<boolean> | null = null;
  private disposed = false;
  private activationEpoch = 0;

  constructor(supabase: SupabaseClient<Database>, cache: WorkspaceCache = workspaceCache) {
    this.supabase = supabase;
    this.cache = cache;
  }

  async activate(user: User): Promise<void> {
    if (this.user?.id === user.id && this.baseSnapshot && !this.disposed) return;
    const accountChanged = this.user?.id !== user.id;
    if (accountChanged) {
      await this.deactivate();
      // Do not leave the previous account's workspace visible while the next account cache/cloud
      // read is pending. The new user's own cache is hydrated below before remote reconciliation.
      useLifeOSStore.getState().setSnapshot({
        workspace: defaultWorkspace(),
        preferences: defaultPreferences(),
      });
      useLifeOSStore.getState().setReady(false);
    }
    const activationEpoch = ++this.activationEpoch;
    this.disposed = false;
    this.user = user;
    useLifeOSStore.getState().setUser(user);

    let cached: WorkspaceCacheRecord | null = null;
    try {
      cached = await this.cache.load(user.id);
      if (!this.isCurrentActivation(user.id, activationEpoch)) return;
      if (cached) {
        this.baseSnapshot = clone(cached.baseSnapshot);
        this.baseRevision = cached.revision;
        this.baseUpdatedAt = cached.updatedAt;
        this.lastLocalSnapshot = clone(cached.snapshot);
        this.dirty = cached.pending;
        useLifeOSStore.getState().setSnapshot(clone(cached.snapshot));
        useLifeOSStore.getState().setReady(true);
        useLifeOSStore
          .getState()
          .setSync('offline', 'Loaded your saved workspace from this device.');
      }

      const remote = await this.fetchRemote(user.id);
      if (!this.isCurrentActivation(user.id, activationEpoch)) return;
      if (!remote) {
        if (cached && cached.revision > 0) {
          useLifeOSStore
            .getState()
            .setSync(
              'error',
              'The cloud workspace row is missing. Your local copy is preserved; no replacement was written.',
            );
          return;
        }
        const empty = cached?.snapshot ?? {
          workspace: defaultWorkspace(),
          preferences: defaultPreferences(),
        };
        this.baseSnapshot = { workspace: defaultWorkspace(), preferences: defaultPreferences() };
        this.baseRevision = 0;
        this.baseUpdatedAt = null;
        this.lastLocalSnapshot = clone(empty);
        useLifeOSStore.getState().setSnapshot(clone(empty));
        useLifeOSStore.getState().setReady(true);
        this.dirty = true;
        await this.persistCache(true);
        if (!this.isCurrentActivation(user.id, activationEpoch)) return;
        await this.pushCloud();
        if (!this.isCurrentActivation(user.id, activationEpoch)) return;
      } else if (!cached) {
        const normalizedRemote = remoteSnapshot(remote);
        this.baseSnapshot = clone(normalizedRemote);
        this.baseRevision = remote.revision;
        this.baseUpdatedAt = remote.updated_at;
        this.lastLocalSnapshot = clone(normalizedRemote);
        this.dirty = false;
        useLifeOSStore.getState().setSnapshot(normalizedRemote);
        useLifeOSStore.getState().setReady(true);
        await this.persistCache(false);
        if (!this.isCurrentActivation(user.id, activationEpoch)) return;
      } else {
        if (remote.revision < cached.revision) {
          useLifeOSStore
            .getState()
            .setSync(
              'error',
              'The cloud revision is older than this device cache. Local data was preserved; automatic overwrite was stopped.',
            );
          return;
        }
        const normalizedRemote = remoteSnapshot(remote);
        const merged = mergeSnapshots(cached.baseSnapshot, cached.snapshot, normalizedRemote, {
          localFallbackTime: timestampOf(cached.updatedAt),
          remoteFallbackTime: timestampOf(remote.updated_at),
        });
        this.baseSnapshot = clone(normalizedRemote);
        this.baseRevision = remote.revision;
        this.baseUpdatedAt = remote.updated_at;
        this.lastLocalSnapshot = clone(merged);
        this.dirty = JSON.stringify(merged) !== JSON.stringify(normalizedRemote) || cached.pending;
        useLifeOSStore.getState().setSnapshot(merged);
        useLifeOSStore.getState().setReady(true);
        await this.persistCache(this.dirty);
        if (!this.isCurrentActivation(user.id, activationEpoch)) return;
        if (this.dirty) {
          await this.pushCloud();
          if (!this.isCurrentActivation(user.id, activationEpoch)) return;
        }
      }
      this.subscribe(user.id);
      if (this.isCurrentActivation(user.id, activationEpoch) && !this.dirty) {
        useLifeOSStore
          .getState()
          .setSync('synced', 'Synced with your LifeOS workspace.', Date.now());
      }
    } catch (error) {
      if (!this.isCurrentActivation(user.id, activationEpoch)) return;
      useLifeOSStore.getState().setReady(Boolean(cached));
      useLifeOSStore
        .getState()
        .setSync(
          cached ? 'offline' : 'error',
          error instanceof Error
            ? `Could not sync: ${error.message}`
            : 'Could not connect to your LifeOS workspace.',
        );
    }
  }

  async updateWorkspace(update: (workspace: Workspace) => void): Promise<void> {
    const next = clone(useLifeOSStore.getState().workspace);
    update(next);
    useLifeOSStore.getState().setWorkspace(next);
    await this.markDirty();
  }

  async updatePreferences(update: (preferences: Preferences) => void): Promise<void> {
    const next = clone(useLifeOSStore.getState().preferences);
    update(next);
    useLifeOSStore.getState().setPreferences(normalizePreferences(next));
    await this.markDirty();
  }

  async markDirty(): Promise<void> {
    if (!this.user || this.disposed) return;
    const userId = this.user.id;
    const activationEpoch = this.activationEpoch;
    const snapshot = currentSnapshot();
    const previous = this.lastLocalSnapshot;
    if (previous) {
      const stamp = Math.max(
        Date.now(),
        timestampOf(this.baseUpdatedAt) + 1,
        snapshot.workspace._lifeosSync.workspaceStamp + 1,
      );
      stampWorkspaceChanges(
        previous.workspace as unknown as Record<string, unknown>,
        snapshot.workspace as unknown as Record<string, unknown>,
        stamp,
      );
      stampPreferenceChanges(
        previous.preferences as unknown as Record<string, unknown>,
        snapshot.preferences as unknown as Record<string, unknown>,
        snapshot.workspace as unknown as Record<string, unknown>,
        stamp,
      );
      // Persist the exact stamped snapshot to Zustand and the offline cache. Stamping only a detached clone
      // would otherwise leave the authoritative in-memory workspace without the timestamps used by merges.
      useLifeOSStore.getState().setSnapshot(snapshot);
    }
    this.lastLocalSnapshot = clone(snapshot);
    this.dirty = true;
    await this.persistCache(true);
    if (!this.isCurrentActivation(userId, activationEpoch)) return;
    useLifeOSStore
      .getState()
      .setSync(
        this.online ? 'syncing' : 'offline',
        this.online ? 'Saving your changes…' : 'Offline — changes are saved on this device.',
      );
    if (!this.online) return;
    if (this.debounceHandle) clearTimeout(this.debounceHandle);
    this.debounceHandle = setTimeout(() => {
      this.debounceHandle = null;
      void this.pushCloud();
    }, 400);
  }

  async setOnline(online: boolean): Promise<void> {
    this.online = online;
    if (!online) {
      this.clearRetryTimer();
      useLifeOSStore.getState().setSync('offline', 'Offline — changes are saved on this device.');
      return;
    }
    this.clearRetryTimer();
    this.retryAttempt = 0;
    if (this.dirty) await this.pushCloud();
    else if (this.user) await this.syncNow();
  }

  async handleAppBackground(): Promise<void> {
    this.clearRetryTimer();
    if (!this.user || this.disposed) return;
    if (this.dirty && this.online) {
      await this.flushCloud();
    }
  }

  async handleAppResume(): Promise<void> {
    if (!this.user || this.disposed) return;
    this.subscribe(this.user.id);
    if (this.online) {
      await this.syncNow();
    }
  }

  async syncNow(): Promise<void> {
    if (!this.user || !this.online || this.disposed) return;
    const userId = this.user.id;
    const activationEpoch = this.activationEpoch;
    if (this.dirty) {
      await this.flushCloud();
      if (!this.isCurrentActivation(userId, activationEpoch)) return;
    }
    try {
      const remote = await this.fetchRemote(userId);
      if (!this.isCurrentActivation(userId, activationEpoch)) return;
      if (!remote) {
        useLifeOSStore
          .getState()
          .setSync('error', 'The cloud workspace row is missing. The local copy was preserved.');
        return;
      }
      if (remote.revision < this.baseRevision) {
        useLifeOSStore
          .getState()
          .setSync(
            'error',
            'The cloud returned an older revision. The newer local base was preserved.',
          );
        return;
      }
      if (remote.revision > this.baseRevision) {
        this.applyRemoteRow(remote, userId, activationEpoch);
      } else if (!this.dirty) {
        useLifeOSStore
          .getState()
          .setSync('synced', 'Up to date with your LifeOS workspace.', Date.now());
      }
    } catch (error) {
      if (!this.isCurrentActivation(userId, activationEpoch)) return;
      useLifeOSStore
        .getState()
        .setSync('offline', error instanceof Error ? error.message : 'Connection lost.');
    }
  }

  async reloadFromCloud(): Promise<boolean> {
    if (!this.user || !this.online || this.disposed) return false;
    const userId = this.user.id;
    const activationEpoch = this.activationEpoch;
    this.clearRetryTimer();
    this.retryAttempt = 0;
    if (this.debounceHandle) {
      clearTimeout(this.debounceHandle);
      this.debounceHandle = null;
    }
    useLifeOSStore.getState().setSync('syncing', 'Reloading workspace from cloud…');
    try {
      const remote = await this.fetchRemote(userId);
      if (!this.isCurrentActivation(userId, activationEpoch)) return false;
      if (!remote) {
        useLifeOSStore
          .getState()
          .setSync('error', 'The cloud workspace row is missing. The local copy was preserved.');
        return false;
      }
      this.dirty = false;
      this.applyRemoteRow(remote, userId, activationEpoch);
      return true;
    } catch (error) {
      if (!this.isCurrentActivation(userId, activationEpoch)) return false;
      useLifeOSStore
        .getState()
        .setSync('error', error instanceof Error ? error.message : 'Could not reload from cloud.');
      return false;
    }
  }

  async flushCloud(): Promise<boolean> {
    this.clearRetryTimer();
    if (this.debounceHandle) {
      clearTimeout(this.debounceHandle);
      this.debounceHandle = null;
    }
    if (!this.dirty) return true;
    if (!this.online) return false;
    return this.pushCloud();
  }

  async deactivate(): Promise<void> {
    this.activationEpoch += 1;
    this.disposed = true;
    this.clearRetryTimer();
    this.retryAttempt = 0;
    if (this.debounceHandle) clearTimeout(this.debounceHandle);
    this.debounceHandle = null;
    const activeChannel = this.channel;
    this.channel = null;
    if (activeChannel) {
      try {
        await this.supabase.removeChannel(activeChannel);
      } catch {
        // A closed transport must not prevent local sign-out/account isolation.
      }
    }
    // Do not let an old account's in-flight RPC update the new account's store/status after an account switch.
    if (this.activePush) await this.activePush.catch(() => false);
    this.user = null;
    this.baseSnapshot = null;
    this.baseRevision = 0;
    this.baseUpdatedAt = null;
    this.lastLocalSnapshot = null;
    this.dirty = false;
  }

  private async fetchRemote(userId: string): Promise<RemoteWorkspaceRow | null> {
    const { data, error } = await this.supabase
      .from('lifeos_workspace')
      .select('data, updated_at, revision')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      data: data.data as RemoteWorkspaceRow['data'],
      updated_at: data.updated_at,
      revision: Number(data.revision) || 0,
    };
  }

  private subscribe(userId: string): void {
    if (this.channel) void this.supabase.removeChannel(this.channel);
    const activationEpoch = this.activationEpoch;
    this.channel = this.supabase
      .channel('lifeos-workspace-sync')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'lifeos_workspace',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          // Realtime callbacks can already be queued when a channel is removed. The captured
          // account + activation epoch prevents an old account's event reaching a new session.
          if (!this.isCurrentActivation(userId, activationEpoch)) return;
          const row = payload.new as unknown as RemoteWorkspaceRow;
          if (row?.data) this.applyRemoteRow(row, userId, activationEpoch);
        },
      )
      .subscribe();
  }

  private applyRemoteRow(row: RemoteWorkspaceRow, userId: string, activationEpoch: number): void {
    if (
      !this.isCurrentActivation(userId, activationEpoch) ||
      this.user?.id !== userId ||
      row.revision <= this.baseRevision ||
      !this.baseSnapshot
    )
      return;
    const remote = remoteSnapshot(row);
    if (this.dirty) {
      const merged = mergeSnapshots(this.baseSnapshot, currentSnapshot(), remote, {
        localFallbackTime: Math.max(Date.now(), timestampOf(this.baseUpdatedAt) + 1),
        remoteFallbackTime: timestampOf(row.updated_at),
      });
      this.baseSnapshot = clone(remote);
      this.baseRevision = row.revision;
      this.baseUpdatedAt = row.updated_at;
      this.lastLocalSnapshot = clone(merged);
      useLifeOSStore.getState().setSnapshot(merged);
      this.dirty = JSON.stringify(merged) !== JSON.stringify(remote);
      const cacheSnapshot = clone(merged);
      const cacheBaseSnapshot = clone(remote);
      const cacheRevision = row.revision;
      const cacheUpdatedAt = row.updated_at;
      const cachePending = this.dirty;
      void this.persistCache(
        cachePending,
        this.user,
        cacheSnapshot,
        cacheBaseSnapshot,
        cacheRevision,
        cacheUpdatedAt,
      )
        .then(() => {
          if (this.isCurrentActivation(userId, activationEpoch) && this.dirty)
            void this.pushCloud();
        })
        .catch((error: unknown) => {
          if (!this.isCurrentActivation(userId, activationEpoch)) return;
          useLifeOSStore
            .getState()
            .setSync(
              'error',
              error instanceof Error
                ? `Local cache could not be updated: ${error.message}`
                : 'Local cache could not be updated.',
            );
        });
    } else {
      this.baseSnapshot = clone(remote);
      this.baseRevision = row.revision;
      this.baseUpdatedAt = row.updated_at;
      this.lastLocalSnapshot = clone(remote);
      useLifeOSStore.getState().setSnapshot(remote);
      const cacheSnapshot = clone(remote);
      void this.persistCache(
        false,
        this.user,
        cacheSnapshot,
        cacheSnapshot,
        row.revision,
        row.updated_at,
      ).catch((error: unknown) => {
        if (!this.isCurrentActivation(userId, activationEpoch)) return;
        useLifeOSStore
          .getState()
          .setSync(
            'error',
            error instanceof Error
              ? `Local cache could not be updated: ${error.message}`
              : 'Local cache could not be updated.',
          );
      });
      useLifeOSStore.getState().setSync('synced', 'Updated from your other device.', Date.now());
    }
  }

  private pushCloud(): Promise<boolean> {
    if (this.activePush) {
      return this.activePush.then(async (result) => {
        if (this.dirty && this.online && !this.disposed) {
          return this.pushCloud();
        }
        return result;
      });
    }

    const task = this.performPush();
    this.activePush = task;
    void task.then(() => {
      if (this.activePush === task) this.activePush = null;
    });
    return task;
  }

  private async performPush(): Promise<boolean> {
    if (!this.user || !this.online || this.disposed) return false;
    const userId = this.user.id;
    const activationEpoch = this.activationEpoch;
    useLifeOSStore.getState().setSync('syncing', 'Syncing changes…');
    try {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        if (!this.isCurrentActivation(userId, activationEpoch)) return false;
        const payload = currentSnapshot();
        const serialized = JSON.stringify(payload);
        if (
          !this.dirty ||
          (this.baseRevision > 0 &&
            this.baseSnapshot &&
            serialized === JSON.stringify(this.baseSnapshot))
        ) {
          this.dirty = false;
          await this.persistCache(false);
          if (!this.isCurrentActivation(userId, activationEpoch)) return false;
          this.clearRetryTimer();
          this.retryAttempt = 0;
          useLifeOSStore.getState().setSync('synced', 'All changes are saved.', Date.now());
          return true;
        }
        const { data, error } = await this.supabase.rpc('save_lifeos_workspace', {
          p_data:
            (payload as unknown as Database['public']['Tables']['lifeos_workspace']['Insert']['data']) ??
            null,
          p_expected_revision: this.baseRevision,
        });
        if (!this.isCurrentActivation(userId, activationEpoch)) return false;
        if (error) throw error;
        const result = parseSaveResult(data);
        if (!result.saved) {
          const remote = await this.fetchRemote(userId);
          if (!this.isCurrentActivation(userId, activationEpoch)) return false;
          if (!remote) throw new Error('The remote workspace changed but could not be reloaded.');
          if (remote.revision < this.baseRevision) {
            useLifeOSStore
              .getState()
              .setSync(
                'error',
                'The conflict reload returned an older revision. The newer known workspace was preserved; no overwrite was attempted.',
              );
            return false;
          }
          const normalizedRemote = remoteSnapshot(remote);
          const merged = mergeSnapshots(this.baseSnapshot, currentSnapshot(), normalizedRemote, {
            localFallbackTime: Math.max(Date.now(), timestampOf(this.baseUpdatedAt) + 1),
            remoteFallbackTime: timestampOf(remote.updated_at),
          });
          this.baseSnapshot = clone(normalizedRemote);
          this.baseRevision = remote.revision;
          this.baseUpdatedAt = remote.updated_at;
          this.lastLocalSnapshot = clone(merged);
          useLifeOSStore.getState().setSnapshot(merged);
          this.dirty = JSON.stringify(merged) !== JSON.stringify(normalizedRemote);
          await this.persistCache(this.dirty);
          if (!this.isCurrentActivation(userId, activationEpoch)) return false;
          continue;
        }
        const acknowledgedRevision = result.newRevision ?? this.baseRevision;
        if (isStaleSaveAcknowledgement(this.baseRevision, acknowledgedRevision)) {
          // A newer Realtime row landed while this RPC was in flight. Keep that newer remote base;
          // compare current state against it and send any remaining merged local edits against its revision.
          const latestLocal = currentSnapshot();
          this.dirty =
            !this.baseSnapshot || JSON.stringify(latestLocal) !== JSON.stringify(this.baseSnapshot);
          this.lastLocalSnapshot = clone(latestLocal);
          await this.persistCache(this.dirty);
          if (!this.isCurrentActivation(userId, activationEpoch)) return false;
          if (!this.dirty) {
            useLifeOSStore.getState().setSync('synced', 'All changes are saved.', Date.now());
            return true;
          }
          continue;
        }
        this.baseRevision = acknowledgedRevision;
        this.baseUpdatedAt = new Date().toISOString();
        this.baseSnapshot = clone(payload);
        this.dirty = JSON.stringify(currentSnapshot()) !== serialized;
        this.lastLocalSnapshot = currentSnapshot();
        await this.persistCache(this.dirty);
        if (!this.isCurrentActivation(userId, activationEpoch)) return false;
        if (!this.dirty) {
          this.clearRetryTimer();
          this.retryAttempt = 0;
          useLifeOSStore.getState().setSync('synced', 'All changes are saved.', Date.now());
          return true;
        }
      }
      useLifeOSStore
        .getState()
        .setSync('error', 'Cloud changes remain pending. Retrying automatically…');
      this.scheduleRetry(userId, activationEpoch);
      return false;
    } catch (error) {
      if (!this.isCurrentActivation(userId, activationEpoch)) return false;
      this.dirty = true;
      await this.persistCache(true);
      if (!this.isCurrentActivation(userId, activationEpoch)) return false;
      useLifeOSStore
        .getState()
        .setSync(
          'error',
          error instanceof Error
            ? `Could not save: ${error.message}`
            : 'Could not save to the cloud.',
        );
      this.scheduleRetry(userId, activationEpoch);
      return false;
    }
  }

  private async persistCache(
    pending: boolean,
    user: User | null = this.user,
    snapshot: WorkspaceSnapshot = currentSnapshot(),
    baseSnapshot: WorkspaceSnapshot | null = this.baseSnapshot,
    revision = this.baseRevision,
    updatedAt = this.baseUpdatedAt,
  ): Promise<void> {
    if (!user || !baseSnapshot) return;
    const record: WorkspaceCacheRecord = {
      snapshot: clone(snapshot),
      baseSnapshot: clone(baseSnapshot),
      revision,
      updatedAt,
      pending,
      cachedAt: Date.now(),
    };
    await this.cache.save(user.id, record);
  }

  private clearRetryTimer(): void {
    if (this.retryHandle) {
      clearTimeout(this.retryHandle);
      this.retryHandle = null;
    }
  }

  private scheduleRetry(userId: string, activationEpoch: number): void {
    if (!this.online || !this.dirty || !this.isCurrentActivation(userId, activationEpoch)) return;
    this.clearRetryTimer();
    const delay = RETRY_DELAYS_MS[Math.min(this.retryAttempt, RETRY_DELAYS_MS.length - 1)]!;
    this.retryAttempt += 1;
    this.retryHandle = setTimeout(() => {
      this.retryHandle = null;
      if (!this.online || !this.dirty || !this.isCurrentActivation(userId, activationEpoch)) return;
      void this.pushCloud();
    }, delay);
  }

  private isCurrentActivation(userId: string, activationEpoch: number): boolean {
    return !this.disposed && this.user?.id === userId && this.activationEpoch === activationEpoch;
  }
}

export const workspaceSync = new WorkspaceSyncService(supabase);
