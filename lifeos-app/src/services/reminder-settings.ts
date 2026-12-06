import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '../core/reminders';

const storageKey = (userId: string) => `lifeos.reminder-settings.v1.${userId}`;

function isReminderSettings(value: unknown): value is ReminderSettings {
  if (value === null || typeof value !== 'object') return false;
  const input = value as Record<string, unknown>;
  const categories = input.categories;
  if (categories === null || typeof categories !== 'object') return false;
  const selected = categories as Record<string, unknown>;
  return (
    typeof input.enabled === 'boolean' &&
    typeof selected.tasks === 'boolean' &&
    typeof selected.study === 'boolean' &&
    typeof selected.habits === 'boolean' &&
    typeof selected.exams === 'boolean'
  );
}

export async function loadReminderSettings(userId: string): Promise<ReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return { enabled: false, categories: { ...DEFAULT_REMINDER_SETTINGS.categories } };
    const parsed: unknown = JSON.parse(raw);
    if (isReminderSettings(parsed)) {
      return { enabled: parsed.enabled, categories: { ...parsed.categories } };
    }
  } catch {
    // A damaged device-local setting must not block workspace startup.
  }
  return { enabled: false, categories: { ...DEFAULT_REMINDER_SETTINGS.categories } };
}

export async function saveReminderSettings(
  userId: string,
  settings: ReminderSettings,
): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(settings));
}
