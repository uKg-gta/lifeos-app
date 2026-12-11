import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react-native';
import StudyScreen from '../../app/(tabs)/study';
import SettingsScreen from '../../app/(tabs)/settings';

vi.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ setParams: vi.fn() }),
}));
vi.mock('expo-document-picker', () => ({ getDocumentAsync: vi.fn() }));
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  cacheDirectory: 'file:///cache/',
  EncodingType: { UTF8: 'utf8' },
  writeAsStringAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: vi.fn(async () => true), shareAsync: vi.fn() }));
vi.mock('../../src/services/reminder-scheduler', () => ({
  ensureAndroidNotificationChannel: vi.fn(async () => undefined),
  readAndroidNotificationPermission: vi.fn(async () => ({
    granted: false,
    canAskAgain: true,
    status: 'undetermined',
  })),
  refreshAndroidReminders: vi.fn(async () => undefined),
  requestAndroidNotificationPermission: vi.fn(async () => ({
    granted: false,
    canAskAgain: true,
    status: 'undetermined',
  })),
}));
vi.mock('../../src/services/reminder-settings', () => ({
  saveReminderSettings: vi.fn(async () => undefined),
}));

afterEach(async () => {
  await cleanup();
});

describe('study target placement', () => {
  it('keeps the daily target editor in Settings rather than the Study screen', async () => {
    await render(<StudyScreen />);
    expect(screen.queryByText('Daily study target (minutes)')).toBeNull();

    await cleanup();
    await render(<SettingsScreen />);
    expect(screen.getByLabelText('Daily study target (hours)')).toBeTruthy();
    expect(screen.getByLabelText('Daily study target (minutes)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save study target' })).toBeTruthy();
  });
});
