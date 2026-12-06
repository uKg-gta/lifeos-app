import { cacheStorage } from './session-storage';
import type { WorkspaceSnapshot } from '../core/types';

const CACHE_PREFIX = 'lifeos:native:workspace:v1:';

export interface WorkspaceCacheRecord {
  snapshot: WorkspaceSnapshot;
  baseSnapshot: WorkspaceSnapshot;
  revision: number;
  updatedAt: string | null;
  pending: boolean;
  cachedAt: number;
}

export interface WorkspaceCache {
  load(userId: string): Promise<WorkspaceCacheRecord | null>;
  save(userId: string, record: WorkspaceCacheRecord): Promise<void>;
  clear(userId: string): Promise<void>;
}

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}${userId}`;
}

function isCacheRecord(value: unknown): value is WorkspaceCacheRecord {
  if (value === null || typeof value !== 'object') return false;
  const candidate = value as Partial<WorkspaceCacheRecord>;
  return (
    candidate.snapshot !== undefined &&
    candidate.baseSnapshot !== undefined &&
    Number.isSafeInteger(candidate.revision) &&
    typeof candidate.pending === 'boolean'
  );
}

export const workspaceCache: WorkspaceCache = {
  async load(userId) {
    const raw = await cacheStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    try {
      const value: unknown = JSON.parse(raw);
      return isCacheRecord(value) ? value : null;
    } catch {
      return null;
    }
  },
  async save(userId, record) {
    await cacheStorage.setItem(cacheKey(userId), JSON.stringify(record));
  },
  async clear(userId) {
    await cacheStorage.removeItem(cacheKey(userId));
  },
};
