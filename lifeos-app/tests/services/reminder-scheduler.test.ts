import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultWorkspace } from '../../src/core/workspace';
import type { ReminderSettings } from '../../src/core/reminders';
import {
  MAX_ANDROID_SCHEDULED_REMINDERS,
  cancelFocusCompletionNotification,
  refreshAndroidReminders,
  scheduleFocusCompletionNotification,
} from '../../src/services/reminder-scheduler';

const mocks = vi.hoisted(() => ({
  platformOS: 'android',
  setHandler: vi.fn(),
  setChannel: vi.fn(),
  getPermissions: vi.fn(),
  getAll: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mocks.platformOS;
    },
  },
}));
vi.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: mocks.setHandler,
  setNotificationChannelAsync: mocks.setChannel,
  getPermissionsAsync: mocks.getPermissions,
  getAllScheduledNotificationsAsync: mocks.getAll,
  cancelScheduledNotificationAsync: mocks.cancel,
  scheduleNotificationAsync: mocks.schedule,
}));

interface ScheduledItem {
  identifier: string;
  content: { data?: Record<string, unknown> };
}
let scheduledItems: ScheduledItem[];

const settings = (enabled: boolean): ReminderSettings => ({
  enabled,
  categories: { tasks: true, study: false, habits: false, exams: false },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.platformOS = 'android';
  scheduledItems = [];
  mocks.setChannel.mockResolvedValue(undefined);
  mocks.getPermissions.mockResolvedValue({ granted: true });
  mocks.getAll.mockImplementation(async () => scheduledItems);
  mocks.cancel.mockImplementation(async (identifier: string) => {
    scheduledItems = scheduledItems.filter((item) => item.identifier !== identifier);
  });
  mocks.schedule.mockImplementation(async (request: unknown) => {
    const content = (request as { content: ScheduledItem['content'] }).content;
    const identifier = `scheduled-${scheduledItems.length + 1}`;
    scheduledItems.push({ identifier, content });
    return { identifier };
  });
});

describe('Android notification scheduling', () => {
  it('replaces only LifeOS reminders and preserves focus notifications', async () => {
    scheduledItems = [
      { identifier: 'old-reminder', content: { data: { lifeosKind: 'reminder' } } },
      { identifier: 'focus', content: { data: { lifeosKind: 'focus' } } },
      { identifier: 'unrelated', content: { data: { source: 'other-app-test' } } },
    ];
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Read polity',
        date: 'today',
        due: '2026-12-06',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
    ];

    await refreshAndroidReminders(workspace, 180, settings(true), new Date(2026, 11, 6, 7));

    expect(mocks.cancel).toHaveBeenCalledWith('old-reminder');
    expect(mocks.cancel).not.toHaveBeenCalledWith('focus');
    expect(mocks.cancel).not.toHaveBeenCalledWith('unrelated');
    expect(mocks.schedule).toHaveBeenCalledTimes(24);
    expect(scheduledItems.filter((item) => item.content.data?.lifeosKind === 'focus')).toHaveLength(
      1,
    );
    expect(
      scheduledItems.filter((item) => item.content.data?.lifeosKind === 'reminder'),
    ).toHaveLength(24);
  });

  it('caps scheduled reminders to MAX_ANDROID_SCHEDULED_REMINDERS chronologically', async () => {
    const workspace = defaultWorkspace();
    workspace.tasks = Array.from({ length: 5 }, (_, index) => ({
      id: index + 1,
      title: `Task ${index + 1}`,
      date: 'today' as const,
      due: '2026-12-06',
      priority: 'High' as const,
      category: 'Study',
      estimate: 0,
      status: 'todo' as const,
    }));

    await refreshAndroidReminders(workspace, 180, settings(true), new Date(2026, 11, 6, 7));

    expect(mocks.schedule).toHaveBeenCalledTimes(MAX_ANDROID_SCHEDULED_REMINDERS);
  });

  it('cancels existing reminders when the user disables them', async () => {
    scheduledItems = [
      { identifier: 'old-reminder', content: { data: { lifeosKind: 'reminder' } } },
    ];
    await refreshAndroidReminders(
      defaultWorkspace(),
      180,
      settings(false),
      new Date(2026, 11, 6, 7),
    );
    expect(mocks.cancel).toHaveBeenCalledWith('old-reminder');
    expect(mocks.schedule).not.toHaveBeenCalled();
    expect(scheduledItems).toHaveLength(0);
  });

  it('schedules and cancels a focus completion notification', async () => {
    await scheduleFocusCompletionNotification(60);
    expect(mocks.schedule).toHaveBeenCalledTimes(1);
    expect(scheduledItems[0]?.content.data?.lifeosKind).toBe('focus');
    await cancelFocusCompletionNotification();
    expect(scheduledItems.filter((item) => item.content.data?.lifeosKind === 'focus')).toHaveLength(
      0,
    );
  });

  it('serializes a focus cancellation behind an in-flight schedule', async () => {
    let markStarted!: () => void;
    let releaseSchedule!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      releaseSchedule = resolve;
    });

    mocks.schedule.mockImplementation(async (request: unknown) => {
      markStarted();
      await gate;
      const content = (request as { content: ScheduledItem['content'] }).content;
      const identifier = 'new-focus';
      scheduledItems.push({ identifier, content });
      return { identifier };
    });

    const scheduling = scheduleFocusCompletionNotification(60);
    await started;
    const cancelling = cancelFocusCompletionNotification();
    releaseSchedule();
    await Promise.all([scheduling, cancelling]);
    expect(scheduledItems.filter((item) => item.content.data?.lifeosKind === 'focus')).toHaveLength(
      0,
    );
  });
});
