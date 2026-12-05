import { describe, expect, it } from 'vitest';
import { buildFocusSession, focusSessionMinutes, focusSessionSeconds, focusTimerSeconds } from '../../src/core/focus-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('focus timer calculations', () => {
  it('uses timestamps for countdown and stopwatch elapsed time', () => {
    const timer = defaultWorkspace().timer;
    timer.mode = 'countdown'; timer.duration = 1500; timer.remaining = 1200; timer.running = true; timer.startedAt = 100000;
    expect(focusTimerSeconds(timer, 130000)).toBe(1170);
    timer.mode = 'stopwatch'; timer.remaining = 10;
    expect(focusTimerSeconds(timer, 130000)).toBe(40);
  });

  it('uses full duration for automatic completion and elapsed duration for manual finish', () => {
    const timer = defaultWorkspace().timer;
    timer.mode = 'countdown'; timer.duration = 1500; timer.remaining = 600; timer.running = true; timer.startedAt = 100000;
    expect(focusSessionSeconds(timer, 130000, true)).toBe(1500);
    expect(focusSessionSeconds(timer, 130000, false)).toBe(930);
    expect(focusSessionMinutes(89)).toBe(1);
  });

  it('clears exam and subject when a custom activity is logged', () => {
    const session = buildFocusSession(12, 3600, '2026-12-06', { subject: 'Polity', topic: 'FRs', exam: 'UPSC', customActivity: 'Mock test' });
    expect(session).toMatchObject({ id: 12, subject: '', topic: 'Mock test', exam: '', minutes: 60, type: 'Study' });
  });
});
