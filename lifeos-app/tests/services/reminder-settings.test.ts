import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '../../src/core/reminders';
import { loadReminderSettings, saveReminderSettings } from '../../src/services/reminder-settings';

const storage = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn(async (key: string) => values.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
  };
});

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: storage.getItem, setItem: storage.setItem },
}));

beforeEach(() => {
  storage.values.clear();
  vi.clearAllMocks();
});

describe('account-scoped reminder settings', () => {
  it('saves and restores preferences separately for each account', async () => {
    const userA: ReminderSettings = {
      enabled: true,
      categories: { tasks: false, study: true, habits: false, exams: true },
    };
    await saveReminderSettings('user-a', userA);

    expect(await loadReminderSettings('user-a')).toEqual(userA);
    expect(await loadReminderSettings('user-b')).toEqual(DEFAULT_REMINDER_SETTINGS);
    expect(storage.setItem).toHaveBeenCalledWith(
      'lifeos.reminder-settings.v1.user-a',
      JSON.stringify(userA),
    );
  });

  it('falls back safely when stored JSON is malformed or has an invalid shape', async () => {
    storage.values.set('lifeos.reminder-settings.v1.user-a', '{broken');
    expect(await loadReminderSettings('user-a')).toEqual(DEFAULT_REMINDER_SETTINGS);

    storage.values.set(
      'lifeos.reminder-settings.v1.user-a',
      JSON.stringify({
        enabled: true,
        categories: { tasks: true, study: 'yes', habits: true, exams: true },
      }),
    );
    expect(await loadReminderSettings('user-a')).toEqual(DEFAULT_REMINDER_SETTINGS);
  });
});
