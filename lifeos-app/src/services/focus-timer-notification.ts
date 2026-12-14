import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import {
  formatFocusNotificationLabel,
  type FocusTimerNotificationAction,
} from '../core/focus-utils';
import type { FocusTimer } from '../core/types';

type NativeFocusTimerNotificationModule = {
  syncTimer(payload: {
    running: boolean;
    paused: boolean;
    mode: string;
    duration: number;
    remaining: number;
    startedAt: number | null;
    label: string;
  }): void;
  dismiss(): void;
  consumePendingActions(): Promise<string>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
};

function getNativeModule(): NativeFocusTimerNotificationModule | null {
  if (Platform.OS !== 'android') return null;
  const candidate = NativeModules.FocusTimerNotification as
    NativeFocusTimerNotificationModule | undefined;
  return candidate && typeof candidate.syncTimer === 'function' ? candidate : null;
}

function isAction(value: unknown): value is FocusTimerNotificationAction {
  if (value === null || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    (record.type === 'pause' || record.type === 'resume' || record.type === 'finish') &&
    typeof record.timestamp === 'number' &&
    Number.isFinite(record.timestamp)
  );
}

export function syncFocusTimerNotification(timer: FocusTimer): void {
  const nativeModule = getNativeModule();
  if (!nativeModule) return;
  if (!(timer.running || timer.paused)) {
    nativeModule.dismiss();
    return;
  }
  nativeModule.syncTimer({
    running: timer.running,
    paused: timer.paused,
    mode: timer.mode,
    duration: timer.duration,
    remaining: timer.remaining,
    startedAt: timer.startedAt,
    label: formatFocusNotificationLabel(timer),
  });
}

export function dismissFocusTimerNotification(): void {
  getNativeModule()?.dismiss();
}

export async function consumePendingFocusTimerActions(): Promise<FocusTimerNotificationAction[]> {
  const nativeModule = getNativeModule();
  if (!nativeModule) return [];
  try {
    const raw = await nativeModule.consumePendingActions();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isAction) : [];
  } catch {
    return [];
  }
}

export function subscribeFocusTimerNotificationActions(
  onAction: (action: FocusTimerNotificationAction) => void,
): () => void {
  const nativeModule = getNativeModule();
  if (!nativeModule) return () => undefined;
  const emitter = new NativeEventEmitter(nativeModule);
  const subscription = emitter.addListener('FocusTimerNotificationAction', (event: unknown) => {
    if (isAction(event)) onAction(event);
  });
  return () => subscription.remove();
}
