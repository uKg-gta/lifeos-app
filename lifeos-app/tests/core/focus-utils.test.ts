import { describe, expect, it } from 'vitest';
import {
  applyFocusTimerNotificationAction,
  buildFocusSession,
  finishFocusTimer,
  focusSessionMinutes,
  focusSessionSeconds,
  focusTimerSeconds,
  formatFocusNotificationLabel,
  pauseFocusTimer,
  resetFocusTimer,
  resolveExpiredFocusTimer,
  setFocusTimerMode,
  setFocusTimerPreset,
  startFocusTimer,
} from '../../src/core/focus-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('focus timer calculations', () => {
  it('uses timestamps for countdown and stopwatch elapsed time', () => {
    const timer = defaultWorkspace().timer;
    timer.mode = 'countdown';
    timer.duration = 1500;
    timer.remaining = 1200;
    timer.running = true;
    timer.startedAt = 100000;
    expect(focusTimerSeconds(timer, 130000)).toBe(1170);
    timer.mode = 'stopwatch';
    timer.remaining = 10;
    expect(focusTimerSeconds(timer, 130000)).toBe(40);
  });
  it('uses full duration for automatic completion and elapsed duration for manual finish', () => {
    const timer = defaultWorkspace().timer;
    timer.mode = 'countdown';
    timer.duration = 1500;
    timer.remaining = 600;
    timer.running = true;
    timer.startedAt = 100000;
    expect(focusSessionSeconds(timer, 130000, true)).toBe(1500);
    expect(focusSessionSeconds(timer, 130000, false)).toBe(930);
    expect(focusSessionMinutes(89)).toBe(1);
  });
  it('clears exam and subject when a custom activity is logged', () => {
    const session = buildFocusSession(12, 3600, '2026-12-06', {
      subject: 'Polity',
      topic: 'FRs',
      exam: 'UPSC',
      customActivity: 'Mock test',
    });
    expect(session).toMatchObject({
      id: 12,
      subject: '',
      topic: 'Mock test',
      exam: '',
      minutes: 60,
      type: 'Study',
    });
  });
});
describe('focus timer state transitions', () => {
  const initial = () => defaultWorkspace().timer;
  it('switches modes and applies a preset while idle', () => {
    expect(setFocusTimerMode(initial(), 'countdown')).toMatchObject({
      mode: 'countdown',
      duration: 1500,
      remaining: 1500,
      running: false,
      paused: false,
      startedAt: null,
    });
    expect(setFocusTimerPreset(initial(), 45)).toMatchObject({
      mode: 'countdown',
      duration: 2700,
      remaining: 2700,
    });
    expect(setFocusTimerMode(initial(), 'stopwatch')).toMatchObject({
      mode: 'stopwatch',
      duration: 0,
      remaining: 0,
    });
  });
  it('starts, pauses, and resumes a countdown without resetting paused time', () => {
    const running = startFocusTimer(setFocusTimerPreset(initial(), 25), 100000, 25);
    expect(running).toMatchObject({
      running: true,
      paused: false,
      startedAt: 100000,
      remaining: 1500,
    });
    const paused = pauseFocusTimer(running, 130000);
    expect(paused).toMatchObject({
      running: false,
      paused: true,
      startedAt: null,
      remaining: 1470,
    });
    expect(startFocusTimer(paused, 200000, 25)).toMatchObject({
      running: true,
      paused: false,
      startedAt: 200000,
      remaining: 1470,
    });
  });
  it('restarts an expired or changed-duration countdown from the requested duration', () => {
    const expired = { ...setFocusTimerPreset(initial(), 25), paused: true, remaining: 0 };
    expect(startFocusTimer(expired, 300000, 25)).toMatchObject({ remaining: 1500, duration: 1500 });
    const changed = { ...setFocusTimerPreset(initial(), 25), paused: true, remaining: 900 };
    expect(startFocusTimer(changed, 300000, 45)).toMatchObject({ remaining: 2700, duration: 2700 });
  });
  it('accumulates elapsed stopwatch seconds on pause', () => {
    const stopwatch = {
      ...initial(),
      mode: 'stopwatch' as const,
      remaining: 12,
      running: true,
      startedAt: 100000,
    };
    expect(pauseFocusTimer(stopwatch, 136500)).toMatchObject({
      remaining: 48,
      running: false,
      paused: true,
      startedAt: null,
    });
  });
  it('reset and finish restore the correct idle value', () => {
    const countdown = {
      ...initial(),
      duration: 1500,
      remaining: 400,
      running: true,
      paused: true,
      startedAt: 100000,
    };
    expect(resetFocusTimer(countdown)).toMatchObject({
      remaining: 1500,
      running: false,
      paused: false,
      startedAt: null,
    });
    expect(finishFocusTimer({ ...countdown, mode: 'stopwatch' })).toMatchObject({
      remaining: 0,
      running: false,
      paused: false,
      startedAt: null,
    });
  });
  it('does not mutate the input timer', () => {
    const timer = initial(),
      started = startFocusTimer(timer, 1000, 25);
    expect(timer).toMatchObject({ running: false, startedAt: null });
    expect(started).not.toBe(timer);
  });

  it('auto-completes an expired background countdown with saved session metadata and completion date', () => {
    const startedAt = new Date(2026, 11, 13, 23, 50, 0).getTime();
    const timer = startFocusTimer(setFocusTimerPreset(initial(), 25), startedAt, 25, {
      exam: 'UPSC',
      subject: 'Polity',
      topic: 'Parliament',
      customActivity: '',
    });

    // Still running after 10 minutes
    expect(resolveExpiredFocusTimer(timer, startedAt + 10 * 60 * 1000, 99)).toEqual({
      completed: false,
    });

    // Reopened next morning after countdown ended at 00:15 on Dec 14
    const reopenedAt = new Date(2026, 11, 14, 7, 0, 0).getTime();
    const resolved = resolveExpiredFocusTimer(timer, reopenedAt, 99);
    expect(resolved.completed).toBe(true);
    if (resolved.completed) {
      expect(resolved.session).toMatchObject({
        id: 99,
        exam: 'UPSC',
        subject: 'Polity',
        topic: 'Parliament',
        minutes: 25,
        date: '2026-12-14',
        type: 'Study',
      });
      expect(resolved.nextTimer).toMatchObject({
        running: false,
        paused: false,
        startedAt: null,
        remaining: 1500,
        exam: '',
        subject: '',
        topic: '',
        customActivity: '',
      });
    }
  });

  it('applies Pause, Resume, and Finish actions from the Android notification shade', () => {
    const startedAt = new Date(2026, 11, 14, 13, 0, 0).getTime();
    const running = startFocusTimer(setFocusTimerPreset(initial(), 50), startedAt, 50, {
      exam: 'UPSC',
      subject: 'Economy',
      topic: 'Inflation',
      customActivity: '',
    });
    expect(formatFocusNotificationLabel(running)).toBe('Economy · Inflation');

    const pausedAt = startedAt + 12 * 60 * 1000;
    const pausedRes = applyFocusTimerNotificationAction(
      running,
      { type: 'pause', timestamp: pausedAt },
      101,
    );
    expect(pausedRes.changed).toBe(true);
    expect(pausedRes.nextTimer).toMatchObject({
      running: false,
      paused: true,
      remaining: 38 * 60,
    });

    const resumedAt = pausedAt + 5 * 60 * 1000;
    const resumedRes = applyFocusTimerNotificationAction(
      pausedRes.nextTimer,
      { type: 'resume', timestamp: resumedAt },
      102,
    );
    expect(resumedRes.changed).toBe(true);
    expect(resumedRes.nextTimer).toMatchObject({
      running: true,
      paused: false,
      remaining: 38 * 60,
      startedAt: resumedAt,
    });

    const finishedAt = resumedAt + 8 * 60 * 1000;
    const finishedRes = applyFocusTimerNotificationAction(
      resumedRes.nextTimer,
      { type: 'finish', timestamp: finishedAt },
      103,
    );
    expect(finishedRes.changed).toBe(true);
    expect(finishedRes.session).toMatchObject({
      id: 103,
      exam: 'UPSC',
      subject: 'Economy',
      topic: 'Inflation',
      minutes: 20,
      date: '2026-12-14',
      type: 'Study',
    });
    expect(finishedRes.nextTimer).toMatchObject({
      running: false,
      paused: false,
      remaining: 3000,
    });
  });
});
