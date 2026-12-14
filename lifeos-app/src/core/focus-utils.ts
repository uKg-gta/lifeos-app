import { dayKey } from './date-utils';
import type { FocusTimer, StudySession } from './types';

/** Pure, immutable focus-timer state transitions. `now` is epoch milliseconds. */
export function setFocusTimerMode(timer: FocusTimer, mode: FocusTimer['mode']): FocusTimer {
  const duration = mode === 'countdown' ? 1500 : 0;
  return {
    ...timer,
    mode,
    duration,
    remaining: duration,
    startedAt: null,
    running: false,
    paused: false,
  };
}
export function setFocusTimerPreset(timer: FocusTimer, minutes: number): FocusTimer {
  const duration = minutes * 60;
  return {
    ...timer,
    mode: 'countdown',
    duration,
    remaining: duration,
    startedAt: null,
    running: false,
    paused: false,
  };
}
export function startFocusTimer(
  timer: FocusTimer,
  now: number,
  countdownMinutes: number,
  details?: Partial<FocusSessionDetails>,
): FocusTimer {
  if (timer.running) return { ...timer };
  const sessionMeta = details
    ? {
        exam: details.exam ?? timer.exam ?? '',
        subject: details.subject ?? timer.subject ?? '',
        topic: details.topic ?? timer.topic ?? '',
        customActivity: details.customActivity ?? timer.customActivity ?? '',
      }
    : {};
  if (timer.mode === 'countdown') {
    const target = countdownMinutes * 60;
    const shouldReset = !timer.paused || timer.remaining <= 0 || timer.duration !== target;
    return {
      ...timer,
      ...sessionMeta,
      duration: shouldReset ? target : timer.duration,
      remaining: shouldReset ? target : timer.remaining,
      startedAt: now,
      running: true,
      paused: false,
    };
  }
  return { ...timer, ...sessionMeta, startedAt: now, running: true, paused: false };
}
export function pauseFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (!timer.running || timer.startedAt === null) return { ...timer };
  const elapsed = Math.floor((now - timer.startedAt) / 1000);
  const remaining =
    timer.mode === 'countdown' ? Math.max(0, timer.remaining - elapsed) : timer.remaining + elapsed;
  return { ...timer, remaining, running: false, paused: true, startedAt: null };
}
export function resetFocusTimer(timer: FocusTimer): FocusTimer {
  return {
    ...timer,
    running: false,
    paused: false,
    startedAt: null,
    remaining: timer.mode === 'countdown' ? timer.duration : 0,
    exam: '',
    subject: '',
    topic: '',
    customActivity: '',
  };
}
export function finishFocusTimer(timer: FocusTimer): FocusTimer {
  return resetFocusTimer(timer);
}

export function focusTimerSeconds(timer: FocusTimer, now = Date.now()): number {
  if (!timer.running || timer.startedAt === null) return timer.remaining;
  const elapsed = Math.floor((now - timer.startedAt) / 1000);
  return timer.mode === 'countdown'
    ? Math.max(0, timer.remaining - elapsed)
    : timer.remaining + elapsed;
}

export function focusSessionSeconds(
  timer: FocusTimer,
  now = Date.now(),
  automatic = false,
): number {
  const elapsed =
    timer.running && timer.startedAt !== null ? Math.floor((now - timer.startedAt) / 1000) : 0;
  if (automatic) return timer.duration;
  return timer.mode === 'countdown'
    ? Math.max(0, timer.duration - timer.remaining + elapsed)
    : timer.remaining + elapsed;
}

export function focusSessionMinutes(seconds: number): number {
  return Math.max(1, Math.round((Number(seconds) || 0) / 60));
}

export interface FocusSessionDetails {
  subject: string;
  topic: string;
  exam: string;
  customActivity: string;
}

export function buildFocusSession(
  id: number,
  seconds: number,
  date: string,
  details: FocusSessionDetails,
): StudySession {
  const custom = details.customActivity.trim();
  return {
    id,
    subject: custom ? '' : details.subject,
    topic: custom || details.topic.trim(),
    minutes: focusSessionMinutes(seconds),
    date,
    type: 'Study',
    exam: custom ? '' : details.exam,
  };
}

export type ExpiredFocusResolution =
  { completed: false } | { completed: true; session: StudySession; nextTimer: FocusTimer };

/**
 * Checks whether a running countdown timer has already reached zero (for example while
 * the app was backgrounded or on another tab) and returns the completed session logged
 * against the actual completion date along with the reset idle timer.
 */
export function resolveExpiredFocusTimer(
  timer: FocusTimer,
  now: number,
  sessionId: number,
): ExpiredFocusResolution {
  if (!timer.running || timer.mode !== 'countdown' || timer.startedAt === null) {
    return { completed: false };
  }
  if (focusTimerSeconds(timer, now) > 0) {
    return { completed: false };
  }
  const completedAt = timer.startedAt + Math.max(0, timer.remaining) * 1000;
  const session = buildFocusSession(
    sessionId,
    focusSessionSeconds(timer, now, true),
    dayKey(new Date(completedAt)),
    {
      exam: timer.exam ?? '',
      subject: timer.subject ?? '',
      topic: timer.topic ?? '',
      customActivity: timer.customActivity ?? '',
    },
  );
  return { completed: true, session, nextTimer: finishFocusTimer(timer) };
}
