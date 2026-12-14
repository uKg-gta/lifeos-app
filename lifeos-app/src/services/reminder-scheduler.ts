import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { buildReminderSchedule, type ReminderSettings } from '../core/reminders';
import type { Workspace } from '../core/types';

const CHANNEL_ID = 'lifeos-reminders';
export const MAX_ANDROID_SCHEDULED_REMINDERS = 60;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'LifeOS reminders',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#B89A62',
  });
}

export async function readAndroidNotificationPermission(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}> {
  if (Platform.OS !== 'android')
    return { granted: false, canAskAgain: false, status: 'unavailable' };
  const permission = await Notifications.getPermissionsAsync();
  return {
    granted: permission.granted,
    canAskAgain: permission.canAskAgain,
    status: permission.status,
  };
}

export async function requestAndroidNotificationPermission(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}> {
  if (Platform.OS !== 'android')
    return { granted: false, canAskAgain: false, status: 'unavailable' };
  await ensureAndroidNotificationChannel();
  const permission = await Notifications.requestPermissionsAsync();
  return {
    granted: permission.granted,
    canAskAgain: permission.canAskAgain,
    status: permission.status,
  };
}

async function cancelKind(kind: 'reminder' | 'focus'): Promise<void> {
  if (Platform.OS !== 'android') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const matching = scheduled.filter((item) => item.content.data?.lifeosKind === kind);
  await Promise.all(
    matching.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

let reminderQueue: Promise<void> = Promise.resolve();

export function refreshAndroidReminders(
  workspace: Workspace,
  studyTargetMins: number,
  settings: ReminderSettings,
  now = new Date(),
): Promise<void> {
  const task = reminderQueue.then(async () => {
    if (Platform.OS !== 'android') return;
    await ensureAndroidNotificationChannel();
    await cancelKind('reminder');
    if (!settings.enabled) return;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    const candidates = buildReminderSchedule(workspace, studyTargetMins, settings, now).slice(
      0,
      MAX_ANDROID_SCHEDULED_REMINDERS,
    );
    for (const candidate of candidates) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: candidate.title,
          body: candidate.body,
          data: { lifeosKind: 'reminder', reminderKey: candidate.id, category: candidate.category },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: candidate.triggerAt,
          channelId: CHANNEL_ID,
        },
      });
    }
  });
  reminderQueue = task.catch(() => undefined);
  return task;
}

let focusQueue: Promise<void> = Promise.resolve();

function enqueueFocusTask(task: () => Promise<void>): Promise<void> {
  const next = focusQueue.then(task);
  focusQueue = next.catch(() => undefined);
  return next;
}

export function scheduleFocusCompletionNotification(seconds: number): Promise<void> {
  return enqueueFocusTask(async () => {
    if (Platform.OS !== 'android') return;
    await ensureAndroidNotificationChannel();
    await cancelKind('focus');
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Focus session complete',
        body: 'Your countdown has finished.',
        data: { lifeosKind: 'focus' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + Math.ceil(seconds) * 1000),
        channelId: CHANNEL_ID,
      },
    });
  });
}

export function cancelFocusCompletionNotification(): Promise<void> {
  return enqueueFocusTask(async () => {
    await cancelKind('focus');
  });
}
