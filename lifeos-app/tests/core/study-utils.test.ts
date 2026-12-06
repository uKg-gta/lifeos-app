import { describe, expect, it } from 'vitest';
import { studyTotals, syllabusProgress, weeklyStudyTarget } from '../../src/core/study-utils';

describe('study totals and targets', () => {
  it('calculates today and Monday-to-today totals without counting future sessions', () => {
    const sessions = [
      {
        id: 1,
        subject: 'History',
        topic: 'Ancient',
        minutes: 45,
        date: '2026-12-06',
        type: 'Reading',
      },
      {
        id: 2,
        subject: 'History',
        topic: 'Medieval',
        minutes: 30,
        date: '2026-12-01',
        type: 'Revision',
      },
      {
        id: 3,
        subject: 'Polity',
        topic: 'Constitution',
        minutes: 20,
        date: '2026-12-07',
        type: 'Reading',
      },
    ];
    expect(studyTotals(sessions, new Date(2026, 11, 6, 12))).toEqual({ today: 45, week: 75 });
  });

  it('calculates syllabus completion from topic rows only', () => {
    const items = [
      {
        id: 1,
        exam: 'UPSC',
        subject: 'Polity',
        topic: 'Preamble',
        status: 'Completed' as const,
        revisions: 0,
      },
      {
        id: 2,
        exam: 'UPSC',
        subject: 'Polity',
        topic: 'FRs',
        status: 'In progress' as const,
        revisions: 0,
      },
      {
        id: 3,
        exam: 'UPSC',
        subject: 'History',
        topic: '',
        status: 'Not started' as const,
        revisions: 0,
      },
    ];
    expect(syllabusProgress(items)).toEqual({ completed: 1, total: 2, percent: 50 });
  });

  it('keeps weekly target at seven times the daily target', () => {
    expect(weeklyStudyTarget(180)).toBe(1260);
    expect(weeklyStudyTarget(0)).toBe(0);
  });
});
