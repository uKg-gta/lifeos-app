import type { FocusTimer, StudySession } from './types';

export function focusTimerSeconds(timer: FocusTimer, now = Date.now()): number {
  if (!timer.running || timer.startedAt === null) return timer.remaining;
  const elapsed = Math.floor((now - timer.startedAt) / 1000);
  return timer.mode === 'countdown' ? Math.max(0, timer.remaining - elapsed) : timer.remaining + elapsed;
}

export function focusSessionSeconds(timer: FocusTimer, now = Date.now(), automatic = false): number {
  const elapsed = timer.running && timer.startedAt !== null ? Math.floor((now - timer.startedAt) / 1000) : 0;
  if (automatic) return timer.duration;
  return timer.mode === 'countdown' ? Math.max(0, timer.duration - timer.remaining + elapsed) : timer.remaining + elapsed;
}

export function focusSessionMinutes(seconds: number): number {
  return Math.max(1, Math.round((Number(seconds) || 0) / 60));
}

export interface FocusSessionDetails { subject: string; topic: string; exam: string; customActivity: string }

export function buildFocusSession(id: number, seconds: number, date: string, details: FocusSessionDetails): StudySession {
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
