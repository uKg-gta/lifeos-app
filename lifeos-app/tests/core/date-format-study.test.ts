import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayKey,
  examDaysLeft,
  formatTime,
  weekStartKey,
  weekdayKey,
} from '../../src/core/date-utils';
import {
  formatClockSeconds,
  formatMinutes,
  formatRupees,
  priorityWeight,
} from '../../src/core/format-utils';
import { formatDuration, formatHoursMinutes, progressText } from '../../src/core/study-utils';

describe('date utilities', () => {
  it('formats local calendar day keys and weekdays', () => {
    const date = new Date(2026, 10, 20, 12);
    expect(dayKey(date)).toBe('2026-11-20');
    expect(weekdayKey('2026-11-20')).toBe(5);
  });
  it('adds days without mutating the original date', () => {
    const original = new Date(2026, 10, 20, 12);
    expect(dayKey(addDays(1, original))).toBe('2026-11-21');
    expect(dayKey(original)).toBe('2026-11-20');
  });
  it('calculates Monday-first week starts and future exam days', () => {
    expect(weekStartKey(new Date(2026, 10, 20, 12))).toBe('2026-11-16');
    expect(examDaysLeft('2026-11-21', new Date(2026, 10, 20, 12))).toBe('1');
    expect(examDaysLeft('invalid', new Date(2026, 10, 20, 12))).toBe('—');
  });
  it('formats 12-hour and 24-hour clocks', () => {
    const date = new Date(2026, 0, 1, 17, 5);
    expect(formatTime(date, '24')).toBe('17:05');
    expect(formatTime(date, '12')).toBe('5:05 PM');
  });
});

describe('format and study utilities', () => {
  it('formats amounts, task priority, and elapsed time', () => {
    expect(priorityWeight('High')).toBe(3);
    expect(priorityWeight('Low')).toBe(1);
    expect(formatMinutes(65)).toBe('1h 5m');
    expect(formatRupees(123456)).toBe('₹1,23,456');
    expect(formatRupees(-500)).toBe('−₹500');
    expect(formatClockSeconds(125)).toBe('02:05');
  });
  it('formats durations and over-target study progress', () => {
    expect(formatDuration(125)).toBe('2h 5m');
    expect(formatHoursMinutes(5)).toBe('0h 05m');
    expect(progressText(90, 180)).toBe('1h 30m studied · 3h target · 50%');
    expect(progressText(210, 180)).toBe('3h 30m studied · 3h target · 117% · 30m over');
    expect(progressText(20, 0)).toBe('20m studied · 0m target · 0% · 20m over');
  });
});
