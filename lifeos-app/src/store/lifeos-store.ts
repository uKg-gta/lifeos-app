import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { defaultPreferences, defaultWorkspace } from '../core/workspace';
import type { Preferences, Workspace, WorkspaceSnapshot } from '../core/types';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '../core/reminders';

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

interface LifeOSState {
  user: User | null;
  workspace: Workspace;
  preferences: Preferences;
  isReady: boolean;
  syncStatus: SyncStatus;
  syncMessage: string;
  lastSyncedAt: number | null;
  reminderSettings: ReminderSettings;
  setReminderSettings: (settings: ReminderSettings) => void;
  setUser: (user: User | null) => void;
  setSnapshot: (snapshot: WorkspaceSnapshot) => void;
  setWorkspace: (workspace: Workspace) => void;
  setPreferences: (preferences: Preferences) => void;
  setReady: (ready: boolean) => void;
  setSync: (status: SyncStatus, message: string, syncedAt?: number | null) => void;
  resetSignedOut: () => void;
}

export const useLifeOSStore = create<LifeOSState>((set) => ({
  user: null,
  workspace: defaultWorkspace(),
  preferences: defaultPreferences(),
  isReady: false,
  syncStatus: 'offline',
  syncMessage: 'Not connected',
  lastSyncedAt: null,
  reminderSettings: { enabled: false, categories: { ...DEFAULT_REMINDER_SETTINGS.categories } },
  setReminderSettings: (reminderSettings) => set({ reminderSettings }),
  setUser: (user) => set({ user }),
  setSnapshot: (snapshot) =>
    set({ workspace: snapshot.workspace, preferences: snapshot.preferences }),
  setWorkspace: (workspace) => set({ workspace }),
  setPreferences: (preferences) => set({ preferences }),
  setReady: (isReady) => set({ isReady }),
  setSync: (syncStatus, syncMessage, lastSyncedAt) =>
    set((state) => ({
      syncStatus,
      syncMessage,
      lastSyncedAt: lastSyncedAt === undefined ? state.lastSyncedAt : lastSyncedAt,
    })),
  resetSignedOut: () =>
    set({
      user: null,
      workspace: defaultWorkspace(),
      preferences: defaultPreferences(),
      isReady: true,
      syncStatus: 'offline',
      syncMessage: 'Sign in to access your workspace.',
      lastSyncedAt: null,
      reminderSettings: { enabled: false, categories: { ...DEFAULT_REMINDER_SETTINGS.categories } },
    }),
}));

export function currentSnapshot(): WorkspaceSnapshot {
  const state = useLifeOSStore.getState();
  return JSON.parse(
    JSON.stringify({ workspace: state.workspace, preferences: state.preferences }),
  ) as WorkspaceSnapshot;
}
