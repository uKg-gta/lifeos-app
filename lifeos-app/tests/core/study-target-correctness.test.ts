import { describe, expect, it } from 'vitest';
import { studyTotals, weeklyStudyTarget } from '../../src/core/study-utils';

describe('daily and weekly study target correctness', () => {
  it('uses a seven-day target derived from the saved daily target', () => {
    expect(weeklyStudyTarget(180)).toBe(1260);
    expect(weeklyStudyTarget(60)).toBe(420);
  });
  it('counts only sessions in the current week and does not count future study', () => {
    const sessions = [
      { id: 1, subject: 'Polity', topic: 'FRs', minutes: 60, date: '2026-12-06', type: 'Reading' },
      {
        id: 2,
        subject: 'History',
        topic: 'Ancient',
        minutes: 30,
        date: '2026-11-29',
        type: 'Reading',
      },
      {
        id: 3,
        subject: 'History',
        topic: 'Modern',
        minutes: 90,
        date: '2026-12-07',
        type: 'Reading',
      },
    ];
    expect(studyTotals(sessions, new Date(2026, 11, 6, 12))).toEqual({ today: 60, week: 60 });
  });
});
